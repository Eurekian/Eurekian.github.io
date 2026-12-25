---
title: 行列式量子蒙特卡罗（DQMC）与费米子负符号问题
description: 从离散 Hubbard–Stratonovich 变换与 Fock 迹行列式恒等式出发，完整实现一维/二维 Hubbard 模型的行列式量子蒙特卡罗（DQMC），涵盖单翻转行列式比值、Sherman–Morrison 快速更新与周期稳定化重构，逐项对拍巨正则 ED，并定量展示半满无符号、掺杂与二维符号问题加剧、低温伪符号病态以及吸引 Hubbard 模型无符号对照
pubDate: 2026-12-15
tags:
  - 计算物理
  - 量子蒙特卡罗
  - DQMC
  - Hubbard 模型
  - 符号问题
  - Python
series: quantum-computational-physics
seriesOrder: 13
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/13-dqmc-sign-problem
draft: false
---

## 问题与模型

研究周期边界排斥（及吸引对比）Hubbard 模型的巨正则有限温热力学（粒子–空穴对称写法）：

$$
H = -t \sum_{\langle i,j \rangle,\sigma} \left( c_{i\sigma}^\dagger c_{j\sigma} + \mathrm{h.c.} \right)
  + U \sum_{i} \left( n_{i\uparrow} - \frac{1}{2} \right)\left( n_{i\downarrow} - \frac{1}{2} \right)
  - \mu \sum_{i,\sigma} n_{i\sigma}.
$$

主计算采用 $N = 4$ 周期链、$t = 1,\ U = 4,\ \beta = 4$，Trotter 步长 $\Delta\tau = 0.125$（$L = \beta / \Delta\tau = 32$ 个虚时切片），扫描四个化学势 $\mu \in \{0.0,\ 0.5,\ 0.8,\ 1.2\}$（每点 600 步平衡 + 2000 步测量，分 20 箱统计），并与精确巨正则 ED 逐点对照。

## 方法与核心实现

### 离散 Hubbard–Stratonovich 变换与行列式权重

通过 Trotter–Suzuki 分解把 $e^{-\beta H}$ 拆为 $L$ 层 $\Delta\tau$ 切片，并在每个时空点 $(i, l)$ 引入离散 Ising 辅助场 $s_{i,l} \in \{+1, -1\}$（Hirsch 变换）将四费米子相互作用项退耦为单粒子二次型：

$$
e^{-\Delta\tau U (n_{i\uparrow} - \tfrac{1}{2})(n_{i\downarrow} - \tfrac{1}{2})}
= \frac{1}{2} e^{-\Delta\tau U / 4} \sum_{s_{i,l} = \pm 1} e^{\lambda\, s_{i,l} (n_{i\uparrow} - n_{i\downarrow})},
\qquad \cosh \lambda = e^{\Delta\tau U / 2}.
$$

退耦后，对定辅助场构型 $\mathbf{s}$ 下的自由费米子求 Fock 空间迹，得到精确的**单粒子行列式恒等式**：

$$
Z = \sum_{\mathbf{s}} \det\!\left(I + B_\uparrow(\mathbf{s})\right) \det\!\left(I + B_\downarrow(\mathbf{s})\right),
\qquad B_\sigma(\mathbf{s}) = B_{\sigma,L} B_{\sigma,L-1} \cdots B_{\sigma,1},
$$

等时单粒子格林函数为 $G_\sigma = (I + B_\sigma)^{-1}$（注意在复相位 Peierls 跳迁下 $\ev{c_i^\dagger c_j} = (\delta_{ij} - G_{ji})$，本工作以复相位 $h$ 专门检验并锁定 $G_{ji}$ 指标顺序，误差 $3.06\times 10^{-16}$，而错用 $G_{ij}$ 偏差达 $0.264$）。

### 单翻转比值、快速更新与重加权测量

翻转单个辅助场 $s_{i,l} \to -s_{i,l}$ 时，行列式比值无需重新求行列式，直接由当前切片等时格林函数对角元给出：

$$
R_\sigma = 1 + \Delta_\sigma \left( 1 - (G_{\sigma, l})_{ii} \right), \qquad \Delta_\sigma = e^{-2\sigma \lambda s_{i,l}} - 1,
$$

接受后利用 Sherman–Morrison 秩-1 公式在 $O(N^2)$ 内更新格林函数 $G_\sigma$，并每隔若干切片显式重构 $G_\sigma$ 抑制累积漂移（实测不重构 32 步后最大漂移达 $3.40\times 10^{-5}$，每 8 步重构一次将漂移压至 $1.50\times 10^{-7}$）。

当权重 $W(\mathbf{s}) = \det(I+B_\uparrow)\det(I+B_\downarrow)$ 出现负值时，以绝对值 $\abs{W(\mathbf{s})}$ 采样，任意观测量按符号重加权计算：

$$
\ev{O} = \frac{\ev{O \cdot \operatorname{sgn}}_{\abs{W}}}{\ev{\operatorname{sgn}}_{\abs{W}}}.
$$

## 数值结果

### 四个化学势下的 DQMC 与巨正则 ED 逐点对照

主参数 $N=4,\ U=4,\ \beta=4,\ \Delta\tau=0.125$ 下，能量 $E$、每格点粒子数 $n$、双占据 $d$ 与平均符号 $\ev{\mathrm{sign}}$ 汇总如下：

| $\mu$ | $E_{\mathrm{DQMC}}$ | $E_{\mathrm{ED}}$ | $n_{\mathrm{DQMC}}$ | $n_{\mathrm{ED}}$ | $d_{\mathrm{DQMC}}$ | $d_{\mathrm{ED}}$ | $\ev{\mathrm{sign}}$ |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| $0.0$ | $-5.949 \pm 0.042$ | $-5.908$ | $1.000000(0)$ | $1.0000$ | $0.0762(18)$ | $0.0784$ | $1.000 \pm 0.000$ |
| $0.5$ | $-7.919 \pm 0.039$ | $-7.881$ | $1.0177(17)$ | $1.0166$ | $0.0906(21)$ | $0.0911$ | $0.999 \pm 0.001$ |
| $0.8$ | $-9.079 \pm 0.035$ | $-9.046$ | $1.0507(22)$ | $1.0502$ | $0.1169(28)$ | $0.1198$ | $0.983 \pm 0.005$ |
| $1.2$ | $-10.791 \pm 0.033$ | $-10.710$ | $1.1570(53)$ | $1.1609$ | $0.2088(49)$ | $0.2153$ | $0.965 \pm 0.008$ |

![N=4 Hubbard 链平均符号与粒子数密度随化学势 μ 变化及 ED 对照](/media/qcp/13-dqmc/sign-density-vs-mu.webp)
*图 1：半满 $\mu=0$ 处因二分格粒子–空穴对称性保证 $\det(I+B_\uparrow)\det(I+B_\downarrow) > 0$，平均符号精确恒为 $+1$ 且 $\ev{n}=1.000000001$；掺杂后（$\mu = 0.5 \to 1.2$）对称保护消失，平均符号逐渐跌至 $0.965 \pm 0.008$，粒子数密度与巨正则 ED 高度一致。*

![DQMC 与精确 ED 在四个化学势下的总能量对比](/media/qcp/13-dqmc/energy-vs-mu.webp)
*图 2：$\Delta\tau = 0.125$ 下 DQMC 与巨正则 ED 的能量对照，四点系统性偏移（$-0.033 \sim -0.081$）主要源于有限 Trotter 步长 $\Delta\tau^2$ 离散误差。*

### Trotter 步长 $\Delta\tau^2$ 标度验证

![Trotter 误差随 Δτ 呈二次幂收敛](/media/qcp/13-dqmc/trotter-scaling.webp)
*图 3：在 $\mu=0$ 下扫描 $\Delta\tau = 0.25 \to 0.125 \to 0.0625$，能量偏差 $\abs{E_{\mathrm{DQMC}} - E_{\mathrm{ED}}}$ 从 $0.345$ 降至 $0.0882$ 再降至 $0.0178$，实测阶数 $p = 1.97 \pm 0.11$ 与 $2.31 \pm 0.33$，清晰印证二阶 Trotter 收敛 $\propto \Delta\tau^2$。*

### 二维符号问题加剧、低温「伪符号」与吸引模型对照

![同化学势下 1D 链与 2D 4×4 方格的平均符号对比](/media/qcp/13-dqmc/sign-1d-vs-2d.webp)
*图 4：同样在 $\mu = 0.5$ 掺杂下，1D 四格点链平均符号尚有 $0.999$，而 2D $4\times 4$ 方格（$N=16$）已明显跌至 $0.9725 \pm 0.0077$——维数与格点数增大使费米子负符号问题呈指数恶化。*

:::warning{title="低温数值病态：「伪符号」效应"}
即使在理论上严格无符号问题的半满 $\mu=0$ 处，当温度降得足够低（$\beta = 8,\ L=64$）时，连乘矩阵 $B = B_L \cdots B_1$ 的条件数飙升至 $5.8 \times 10^{20}$（远超双精度机器精度 $10^{16}$），导致朴素矩阵连乘计算 $\det(I+B)$ 时高达 **50%** 的构型出现虚假负号——高精度算术独立证实这些构型的真实行列式全部严格为正！这说明大 $\beta$ 的生产级 DQMC 必须引入分块 QR / UDV 矩阵稳定化分解。
:::

相对地，在 **吸引 Hubbard 模型（$U = -4 < 0$）** 中，采用电荷通道 HS 变换使 $\uparrow$ 与 $\downarrow$ 两自旋矩阵完全相同，$W(\mathbf{s}) = [\det(I + B(\mathbf{s}))]^2 \ge 0$ 在**任意化学势 $\mu$ 与任意晶格上恒严格非负**！

![吸引 Hubbard 模型（U=-4）在任意化学势下平均符号恒为 +1](/media/qcp/13-dqmc/attractive-hubbard.webp)
*图 5：吸引 Hubbard 模型（$U=-4$）在 $\mu = 0, 0.5, 0.8$ 任意掺杂下平均符号严格保持 $+1.000$，粒子数密度与双占据与巨正则 ED 精确吻合，与排斥模型的符号问题形成鲜明对比。*

## 验证与工程要点

- **全链路数学恒等式验证**：覆盖 HS 恒等式（残差 $0$）、16 维随机厄米阵 Fock 迹恒等式（$2.65\times 10^{-14}$）、复相位 Peierls 格林函数指标分辨、$U=0$ 自由极限（$1.4\times 10^{-13}$）、40 次随机翻转比值检验（$4.9\times 10^{-15}$，错误候选公式偏差 $0.74\sim 3.95$）及 19 组独立 `pytest` 测试套件全绿通过。
