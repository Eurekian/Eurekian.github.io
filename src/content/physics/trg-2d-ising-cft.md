---
title: 张量重整化群（TRG）求解二维 Ising 与 CFT 数据
description: 从二维经典方格 Ising 模型的张量网络表示出发，实现 Levin–Nave 棋盘格 SVD 分解、简并簇保护与 Z₂ 宇称纯化、粗粒化及重整化归一化，将自由能对拍 Onsager 精确解至 1e-6 量级，并在临界点精确提取二维 Ising 共形场论（CFT）中心荷 c=1/2 与标度维数 Δσ=1/8、Δε=1
pubDate: 2026-11-24
tags:
  - 计算物理
  - TRG
  - 张量网络
  - Ising 模型
  - CFT
  - Python
series: quantum-computational-physics
seriesOrder: 10
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/10-trg-ising-cft
draft: false
---

## 问题与模型

二维经典方格 Ising 模型（$J=1,\ h=0$）配分函数为 $Z = \sum_{\{\sigma_i = \pm 1\}} \exp\left(\beta \sum_{\langle i,j\rangle} \sigma_i \sigma_j\right)$，精确临界逆温为 $\beta_c = \tfrac{1}{2}\ln(1 + \sqrt{2}) \approx 0.4406867935$。利用对偶变换可将每条键的 Boltzmann 权重矩阵分解为 $2\times 2$ 矩阵的平方根，从而把整个二维配分函数写成四腿局域张量 $T[u, l, d, r]$ 的二维网格缩并：

$$
Z = \operatorname{tTr}\!\left(\prod_{i} T_{u_i l_i d_i r_i}\right).
$$

**张量重整化群（TRG，Levin–Nave 2007）** 通过「SVD 拆解截断 $\to$ 四张量粗粒化缩并 $\to$ 归一化重整化」三步迭代，每步将格点数减半（$N \to N/2$，形成 $45^\circ$ 旋转方格），在仅需 $k \approx 25$ 步内即可触及 $N = 2^{25} \approx 3.3\times 10^7$ 格点的热力学极限，并从粗粒化后的转移矩阵直接读出临界点的 **共形场论（CFT）数据**（中心荷 $c$ 与主算符标度维数 $\Delta_\sigma, \Delta_\epsilon$）。

## 方法与核心实现

### TRG 三步迭代与内存降阶

1. **棋盘格分工 SVD 与截断**：偶数格点按 $(u,l)\mid(d,r)$ 拆为 $S_1, S_3$，奇数格点按 $(l,d)\mid(r,u)$ 拆为 $S_2, S_4$（注意每个格点只拆一次，总计 $2N$ 块 $S$ 张量）；截断至最多 $D_{\mathrm{cut}}$ 个奇异值。
2. **粗粒化缩并**：围绕每个偶格点西北角，将四块相邻的 $S$ 张量缩并为新的四腿粗张量 $T'[u', l', d', r']$；采用手工两步矩阵乘 / `tensordot` 避免 `einsum` 中间量爆出 $O(D^6)$ 内存，将峰值空间压回 $O(D^4)$。
3. **重整化归一化**：每轮提取标量因子 $\lambda_k = \operatorname{Tr}(M_k)$（或范数）归一化 $T_k \leftarrow T_k / \lambda_k$，将配分函数对数安全累加为每格点自由能，彻底避免浮点数溢出。

![重整化因子序列收敛与不做重整化在第 9 轮发生 float64 溢出](/media/qcp/10-trg/lambda-renorm.webp)
*图 1：左图为临界点重整化因子序列 $\ln \lambda_k$ 稳定收敛至 $-0.64$；右图显示若省去第 3 步归一化，张量最大元素在第 7 轮即飙升至 $10^{103}$，第 9 轮直接 `float64` 溢出为 `inf`。*

### 简并簇整取与 $\mathbb{Z}_2$ 宇称纯化

:::warning{title="为何必须做简并截断保护与宇称纯化"}
二维 Ising 模型的转移矩阵具备精确 $\mathbb{Z}_2$ 自旋翻转对称性，其本征谱分解为偶宇称（含单位算符 $I$ 与能量算符 $\epsilon$）与奇宇称（含自旋算符 $\sigma$）两个独立块。
- **简并截断陷阱**：若截断维度 $D_{\mathrm{cut}}$ 恰好切在一组简并奇异值中间，会人为破坏 $\mathbb{Z}_2$ 宇称或旋转对称性；实现中先以相对噪声底 `sv_floor = 1e-12` 剔除数值噪底（防止噪声平台被链式判据误串导致维度爆炸），再对截断点所落简并簇整簇保留。
- **宇称纯化**：NumPy 的 SVD 在简并子空间内会任意混合偶、奇宇称向量；在每个简并簇内对 $\mathbb{Z}_2$ 宇称算符对角化重选基矢后，跨宇称块泄漏被压制在 $10^{-16} \sim 10^{-13}$ 量级，使奇宇称块中的 $\Delta_\sigma$ 与偶宇称块中的 $\Delta_\epsilon$ 清晰分离。
:::

## 数值结果

### 自由能对拍 Onsager 精确解

在小格点（$L=2, 4$ 环面）验证一步无截断 TRG 映射精确保持配分函数至 $10^{-15}$ 机器精度后，在全温区 $\beta \in [0.05, 1.0]$ 跑 25 轮 TRG 对拍 Onsager 精确积分：
- 高温与低温远离临界区，在 $D_{\mathrm{cut}}=16, 20$ 时相对误差低至 $10^{-16} \sim 10^{-8}$；
- 在最困难的临界点近旁（$\beta \approx 0.4397$），随截断维度 $D_{\mathrm{cut}} = 8 \to 12 \to 16 \to 20$，相对误差单调压缩：$8.40\times 10^{-5} \to 1.09\times 10^{-5} \to 5.08\times 10^{-6} \to 2.17\times 10^{-6}$。

### 临界点 CFT 数据：中心荷 $c$ 与标度维数 $\Delta$

在临界点 $\beta = \beta_c$ 处，由第 $k$ 轮粗粒化张量构造单行转移矩阵 $R$ 并按 $\mathbb{Z}_2$ 宇称分块对角化，取本征值 $\mu_n$ 即可由 Cardy 关系读出中心荷 $c$ 与标度维数 $\Delta_n = \frac{1}{2\pi}\ln(\mu_0 / \mu_n)$：

| 物理量 | 二维 Ising CFT 精确值 | TRG 实测（$D_{\mathrm{cut}}=32,\ k=7$） | 相对/绝对偏差 |
| --- | :---: | :---: | :---: |
| 中心荷 $c$ | $1/2 = 0.50000$ | $0.4995$ | $-5 \times 10^{-4}$ |
| 自旋主算符 $\Delta_\sigma$（奇块） | $1/8 = 0.12500$ | $0.125048$ | $+4.8 \times 10^{-5}$ |
| 能量主算符 $\Delta_\epsilon$（偶块） | $1.00000$ | $0.999660$ | $-3.4 \times 10^{-4}$ |
| 跨宇称块泄漏 | $0$ | $4.71 \times 10^{-14}$ | 机器精度 |

![临界点标度维数谱与中心荷 c 随 TRG 轮数演化](/media/qcp/10-trg/cft-spectrum-c.webp)
*图 2：左图为 $D_{\mathrm{cut}}=32$ 第 7 轮偶/奇宇称块的标度维数谱，精准重现 $\Delta = 0, 1/8, 1, 9/8, 2, \dots$ 全部 Ising CFT 塔；右图展示中心荷 $c$ 在低 $D_{\mathrm{cut}}$ 下随 RG 步数逐渐偏离 $1/2$（有限 $D$ 截断流向平庸不动点），而 $D_{\mathrm{cut}} = 32$ 在第 4–12 轮维持极平坦的 $c=1/2$ 平台。*

![中心荷与 Δσ 误差随截断键维 D_cut 收敛标度](/media/qcp/10-trg/dcut-convergence.webp)
*图 3：中心荷 $c$（第 5–10 轮均值）与 $\Delta_\sigma$ 随 $D_{\mathrm{cut}}$ 稳健收敛至 $1/2$ 与 $1/8$；右图显示 $\abs{\Delta_\sigma - 1/8}$ 在 $D_{\mathrm{cut}} = 6 \to 32$ 间从 $7.6\times 10^{-3}$ 降至 $4.8\times 10^{-5}$。*

![朴素 SVD 与简并宇称纯化模式对 Δσ 提取的对比](/media/qcp/10-trg/naive-vs-degenerate.webp)
*图 4：朴素 SVD 与简并宇称纯化模式对比。在 $D_{\mathrm{cut}}=32$ 无簇被截断时，全谱次大本征值 $\Delta_1$ 两者一致，但朴素模式丢失宇称追踪导致奇宇称块为空（无法按对称性自动归类 $\sigma$ 与 $\epsilon$）；宇称纯化模式则在全程保持 $< 10^{-13}$ 泄漏并精准分离两扇区。*

### 非临界 RG 流向验证

将温度偏离临界点（$D_{\mathrm{cut}}=16$）：
- **高温顺磁相（$\beta = 0.35 < \beta_c$）**：$\Delta_\sigma$ 随轮数发散（第 1 轮 $0.292 \to$ 第 9 轮 $4.084$），所有激发被重整化流冲向无穷大，流向唯一高温平凡不动点；
- **低温铁磁相（$\beta = 0.55 > \beta_c$）**：$\Delta_\sigma$ 指数塌缩至零（第 1 轮 $0.041 \to$ 第 7 轮 $10^{-6} \to$ 第 8 轮 $0.000000$），奇/偶最低两态精确二重简并，流向 $\mathbb{Z}_2$ 自发对称破缺铁磁不动点！

## 验证与工程要点

- **零共享独立对照 + 5 类变异测试**：独立实现暴力求和、行转移矩阵精确收缩与 Onsager 积分，覆盖小格不变性、高温级数、无重整化溢出、宇称泄漏与谱维数计数全部 5 项核心校检；整套生产数据无随机数、重跑 SHA256 逐字节一致。
