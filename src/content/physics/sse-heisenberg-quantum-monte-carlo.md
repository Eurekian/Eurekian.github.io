---
title: 随机级数展开（SSE）量子蒙特卡罗模拟 Heisenberg 模型
description: 以自写 C++17 核心（Python/ctypes 驱动）实现随机级数展开（SSE）量子蒙特卡罗（含交错基消负符号、对角更新、4 腿顶点链接与算子环更新），系统计算一维 S=1/2 反铁磁链热力学曲线、结构因子 S(q)、交错关联 C(r) 及二维 4×4、8×8 方格低温基态能量
pubDate: 2026-12-09
tags:
  - 计算物理
  - 量子蒙特卡罗
  - SSE
  - Heisenberg 模型
  - C++
  - Python
series: quantum-computational-physics
seriesOrder: 12
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/12-sse-heisenberg
draft: false
---

## 问题与模型

研究一维周期链（$N = 8, 10, 32$，$N_b = N$）与二维周期方格（$4\times 4,\ 8\times 8$，$N_b = 2N$）上的自旋-$1/2$ 反铁磁 Heisenberg 模型（$J = 1,\ k_B = 1$）：

$$
H = \sum_{b=1}^{N_b} \mathbf{S}_{i_b} \cdot \mathbf{S}_{j_b}, \qquad \mathbf{S}_i = \frac{1}{2}\boldsymbol{\sigma}_i.
$$

**随机级数展开（Stochastic Series Expansion, SSE）** 将配分函数 $Z = \operatorname{Tr}(e^{-\beta H})$ 直接按逆温 $\beta$ 做泰勒展开，完全没有 Trotter 时间步离散化误差；配合非局域的**算子环更新（operator-loop update）**，在临界与低温区依然保持极短的自关联时间。

## 方法与核心实现

### 键算子分解与交错基消负符号

将每条键的哈密顿量分解为常数项、对角项与非对角翻转项：

$$
H_b = \underbrace{\frac{1}{4}}_{H_{1,b}} + \underbrace{\left(S_i^z S_j^z - \frac{1}{4}\right)}_{H_{2,b}} + \underbrace{\frac{1}{2}\left(S_i^+ S_j^- + S_i^- S_j^+\right)}_{H_{3,b}}.
$$

常数项 $H_{1,b} = \tfrac{1}{4}$ 对全部键求和贡献整体偏移 $N_b/4$。在二分格子上施加交错子格绕 $z$ 轴转动 $U = \exp\!\left(i\pi\sum_{i\in B} S_i^z\right)$ 后，$-H_{2,b} = \tfrac{1}{4} - S_i^z S_j^z$ 与 $-U H_{3,b} U^\dagger = \tfrac{1}{2}(S_i^+ S_j^- + S_i^- S_j^+)$ **仅在两自旋反平行时非零且矩阵元恒为 $+1/2$**，彻底消除量子蒙特卡罗负符号问题（且绕 $z$ 轴转动保持所有 $S^z$ 关联与静态结构因子 $S(q)$ 不变）。

采用定长截断算子串 $S_M$（空位填恒等算符，编码 $s=0$ 为恒等、$s=2b$ 为对角键、$s=2b+1$ 为非对角键，使 $s \oplus 1$ 一步切换对角/非对角类型），合法构型权重为

$$
Z_M = e^{-\beta N_b / 4} \sum_{S_M,\ \alpha} \left(\frac{\beta}{2}\right)^n \frac{(M-n)!}{M!}\, I_{\mathrm{valid}}(\alpha, S_M).
$$

### 对角更新与 4 腿顶点算子环更新

每个蒙特卡罗步由两阶段构成：
1. **对角更新**：沿虚时位置 $p = 0, \dots, M-1$ 扫描并维护传播自旋态 $\ket{\alpha_p}$。遇恒等算符随机选键 $b$，若两端自旋反平行则以概率 $P_{\mathrm{ins}} = \min\!\left(1, \frac{\beta N_b}{2(M - n)}\right)$ 插入对角算符；遇对角算符以 $P_{\mathrm{rem}} = \min\!\left(1, \frac{2(M - n + 1)}{\beta N_b}\right)$ 删除；遇非对角算符则原地翻转该键两自旋。
2. **算子环更新**：将每个非恒等算符视为 4 腿顶点（进腿 $0,1$，出腿 $2,3$），为每个格点串联垂直周期链接数组 $X[v]$（无链接以 **`-1`** 标记，避免把合法腿号 `0` 误作空哨兵；环遍历状态存于独立数组）。每条闭合环按「顶点内 $v \leftrightarrow v\oplus 1$ 与顶点间 $v \to X[v]$ 交替行走」构成，整条环以 $1/2$ 概率无拒绝翻转所有经过算符的对角/非对角类型，并同步更新关联格点的初始自旋。

能量与比热直接由展开阶数 $n$ 的一、二阶矩读出（热身阶段自动扩增 $M$，随后再加至少 $25\%$ 裕量并固定 $M$ 重新平衡采样，若采样中触及 $n > \lfloor 7M/8\rfloor$ 自动报错扩容重启）：

$$
E = -\frac{\ev{n}}{\beta} + \frac{N_b}{4}, \qquad
c_v = \frac{1}{N}\left( \ev{n^2} - \ev{n}^2 - \ev{n} \right).
$$

核心采样循环以 **C++17** 编写（`xoshiro256**` 伪随机数引擎 + 零动态分配内循环），通过 Python `ctypes` 编译驱动与统计分析。

## 数值结果

### 一维链热力学曲线与 ED / Bethe 对照

在 $N = 8, 10$ 上与全谱稠密 ED 逐点对照（每点 4 条独立 replica，共 $4\times 10^5 \sim 1.6\times 10^6$ 次测量）：$T \ge 0.5$ 全温区全部落在 $3\sigma$ 内，最大偏差仅 $0.88\sigma$（能量 $E$）与 $0.87\sigma$（比热 $c_v$）。在高温极限 $T = 4, 8, 20$ 上，展开阶数 $\ev{n}$ 与高温级数 $\beta N_b(\tfrac{1}{4} + \tfrac{3}{16}\beta)$ 吻合至 $1.08\%$ 以内。

![一维 Heisenberg 链每格点能量 E/N 随温度 T 变化及 ED/Bethe 对照](/media/qcp/12-sse/energy-vs-t.webp)
*图 1：$N=32$ 一维周期链的 SSE 能量曲线 $E(T)/N$，叠加 $N=8, 10$ 精确 ED 与 Bethe ansatz 热力学极限 $1/4 - \ln 2 = -0.443147$。在 $N=32,\ \beta=16$ 时实测 $E/N = -0.442411(40)$（与无限链基态仅差 $0.17\%$），$\ev{n}/(\beta N) = 0.69241$ 精准逼近 $\ln 2 \approx 0.69315$。*

![一维 Heisenberg 链每格点比热 cv(T) 与 ED 对照](/media/qcp/12-sse/specific-heat-vs-t.webp)
*图 2：每格点比热 $c_v(T)$ 在 $T \approx 0.5$ 附近呈现反铁磁短程关联宽峰（$N=32$ 峰高 $0.352$，略低于 $N=8$ 的 $0.363$）。在极低温区因 $\operatorname{Var}(n) - \ev{n}$ 存在大数相减，比热统计误差棒自然增大，由逐箱 jackknife 如实刻画。*

### 静态结构因子 $S(q)$ 与交错自旋关联 $C(r)$

![N=32 静态结构因子 S(q) 在反铁磁波矢 q=π 处随降温尖锐隆起](/media/qcp/12-sse/structure-factor.webp)
*图 3：$N=32$ 链的静态结构因子 $S(q)$。随温度降低，$q = \pi$ 处的反铁磁峰迅速增长（$T=0.5$ 时 $S(\pi)=0.611$，$T=0.0625$ 时增至 $1.23$），全动量求和规则 $\frac{1}{N}\sum_q S(q) = \frac{1}{4}$ 逐点精确成立至 $10^{-14}$。*

![N=32 交错自旋关联 (-1)^r <Sz_0 Sz_r> 随距离与温度演化](/media/qcp/12-sse/staggered-correlations.webp)
*图 4：交错自旋关联 $(-1)^r \ev{S_0^z S_r^z}$（仅绘制 $\abs{C(r)} > 3\sigma$ 的显著点）。降温后关联长度迅速伸长，展现一维临界反铁磁链趋向准长程幂律关联的低温特征。*

### 二维周期方格低温基态能量

无需改动任何核心算法、仅切换周期方格键表（$4\times 4$ 有 $N_b = 32$，$8\times 8$ 有 $N_b = 128$），即可直接求解二维量子反铁磁体：

| 二维晶格 | 最低模拟温度（最大 $\beta$） | SSE 实测 $E / N$ | 精确 / 文献参考值 | 偏差 |
| :---: | :---: | :---: | :---: | :---: |
| $4 \times 4$（$N=16$） | $\beta = 12$（$T = 0.0833$） | $-0.701633(171)$ | $-0.701780$（ED 精确基态） | 相对差 $2.1\times 10^{-4}$（$< 1\sigma$） |
| $8 \times 8$（$N=64$） | $\beta = 20$（$T = 0.0500$） | $-0.67332(7)$ | $\approx -0.67349$（Sandvik QMC 基准） | 吻合至 $10^{-4}$ 量级 |

## 验证与工程要点

- **五重独立校检 + 14 类 C++ 内核变异测试**：除两套独立 ED 与高温级数外，在 4 格点定长 $M$ 体系上实现了**全部合法 SSE 构型的精确枚举**，逐项对拍 SSE 采样分布；并在 C++ 内核内置 14 种可控缺陷（漏 $N_b/4$、漏 $1/2$、把 `0` 当空链接、漏自旋更新、禁环更新、漏 $-\ev{n}$ 等），确认每种错误均触发对应测试报错。
