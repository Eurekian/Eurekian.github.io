---
title: Hubbard 环上的 Lanczos 方法与单粒子谱函数
description: 在 U(1)×U(1) 守恒分块与周期边界 Jordan–Wigner 符号基础上，实现全重正交 Lanczos 三对角化与连分数格林函数，计算 N=8 半满 Hubbard 环单粒子态密度、观测 U=0→8 的 Mott 能隙打开，并剖析基态简并陷阱与能量/谱形收敛差异
pubDate: 2026-09-29
tags:
  - 计算物理
  - Lanczos
  - 谱函数
  - Hubbard 模型
  - Python
series: quantum-computational-physics
seriesOrder: 3
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/03-hubbard-ring-lanczos
draft: false
---

## 问题与模型

研究 $N$ 格点周期边界一维 Hubbard 环（格点指标按 $\bmod\, N$ 首尾相连）：

$$
H = -t \sum_{j=0}^{N-1} \sum_{\sigma \in \{\uparrow,\downarrow\}} \left( c_{j\sigma}^\dagger c_{j+1,\sigma} + \mathrm{h.c.} \right) + U \sum_{j=0}^{N-1} n_{j\uparrow} n_{j\downarrow},
$$

主计算取 $N = 8,\ t = 1.0,\ U = 4.0$、半填充 $(N_\uparrow, N_\downarrow) = (4,4)$ 以及洛伦兹展宽 $\eta = 0.11$。此时全 Fock 空间维数为 $4^8 = 65{,}536$，利用 $U(1) \times U(1)$ 守恒分块后，$(4,4)$ 半填充块维数降至

$$
\dim(4,4) = \binom{8}{4}\binom{8}{4} = 70 \times 70 = 4900.
$$

相比稠密对角化动辄 $O(D^3)$ 的开销，本文通过 **矩阵无关（matrix-free）的 Lanczos 三对角化** 求取基态，再结合 **连分数展开**（continued fraction）直接求取零温单粒子格林函数与总态密度 $\rho(\omega - \mu)$，进而研究强关联导致的 Mott 能隙演化与数值收敛特性。

## 方法与核心实现

### 环上周期边界的 Jordan–Wigner 相位

每个自旋种类的占据用 $N$ 位整数 `mask` 编码（低位 bit $j$ 对应格点 $j$），建表一次即得长度为 $2^N$ 的 $O(1)$ 查找数组 `up_index` / `down_index`（非法占据记 $-1$），使块内指标直接由 `up_index[u] * dim_down + down_index[d]` 定位，无需任何二分查找。

在约定 $c_{j\sigma}^\dagger \ket{m} = (-1)^{\operatorname{popcount}(m \,\&\, (2^j - 1))} \ket{m + 2^j}$ 下：
- 相邻格点 $(j, j+1)$ 的体内跃迁，产生与湮灭两次 JW 符号相互抵消恒为 $+1$；
- **环的闭合边界键 $(N-1, 0)$** 跨越中间全部 $N-2$ 个格点，携带非平凡费米子边界相位 $(-1)^{\operatorname{popcount}(m \,\&\, \text{中间位})}$。遗漏该相位会使模型暗中变为反周期边界，在 $U=0$ 自由费米子解析基准下立即暴露。

### 全重正交 Lanczos 三对角化

给定归一化初始矢量 $\ket{\phi_0}$，三项递推逐步构造 Krylov 子空间正交基 $V = [\ket{\phi_0}, \dots, \ket{\phi_M}]^\top$ 与三对角矩阵 $T = \operatorname{tridiag}(b_{m-1}, a_m, b_m)$：

$$
\begin{aligned}
\ket{w} &= H\ket{\phi_m}, \qquad a_m = \braket{\phi_m}{w}, \\
\ket{w'} &= \ket{w} - a_m\ket{\phi_m} - b_{m-1}\ket{\phi_{m-1}}, \qquad b_m = \norm{w'}.
\end{aligned}
$$

有限浮点精度下，常规 Lanczos 会迅速丢失全局正交性并滋生“鬼本征值”。采用预分配矩阵视图执行**两遍完全重正交化（twice is enough）**，既保证 $\norm{V V^\top - I}_\infty$ 维持在机器精度，又避免了每步复制基矢列表带来的 $O(M^2 D)$ 额外开销：

```python
for step in range(self.max_steps):
    w = self.apply_H(phi)
    a_m = float(phi @ w)
    alphas.append(a_m)
    w -= a_m * phi + b_prev * v_prev

    if self.reorthogonalize and self.store_basis:
        for _ in range(2):
            v_mat = v_arr[:n_vec]  # 零拷贝视图
            w -= v_mat.T @ (v_mat @ w)

    b_m = float(np.linalg.norm(w))
    if b_m < self.tol:             # 不变子空间已穷尽（如基态起点 b_0 = 0）
        breakdown = True
        break
    if step == self.max_steps - 1:
        break
    betas.append(b_m)
    v_prev, phi = phi, w / b_m
    b_prev = b_m
    if self.store_basis:
        v_arr[n_vec] = phi
        n_vec += 1
```

### 连分数格林函数与单粒子谱函数

从半满基态 $\ket{\Phi_0}$（能量 $E_0$）出发，分别构造电子**加法态** $\ket{\Psi_0^{\mathrm{add}}} = c_{j\sigma}^\dagger \ket{\Phi_0}$（落入 $(N_\uparrow+1, N_\downarrow)$ 或 $(N_\uparrow, N_\downarrow+1)$ 目标块）与**减法态** $\ket{\Psi_0^{\mathrm{rem}}} = c_{j\sigma} \ket{\Phi_0}$（落入 $N_\sigma - 1$ 目标块），记录范数平方权重 $\alpha^2 = \norm{\Psi_0}^2$，对归一化后的 $\ket{\Psi_0}/\alpha$ 在对应目标块内执行第二次 Lanczos 得到系数 $\{a_m, b_m\}$。

由分块矩阵求逆可得预解式（resolvent）的 $(0,0)$ 矩阵元具有嵌套连分数形式：

$$
g_{00}(z) = \mel{\phi_0}{(z - H)^{-1}}{\phi_0} = \cfrac{1}{z - a_0 - \cfrac{b_0^2}{z - a_1 - \cfrac{b_1^2}{\ddots - \cfrac{b_{M-1}^2}{z - a_M}}}}.
$$

总态密度由加、减两支谱叠加而成，化学势由 $\mu = \tfrac{1}{2}[E_0(N+1) - E_0(N-1)]$ 确定：

$$
\begin{aligned}
\rho_{j\sigma}^{\mathrm{add}}(\omega) &= -\frac{1}{\pi}\operatorname{Im}\!\left[\alpha_{\mathrm{add}}^2\, g_{00}^{\mathrm{add}}(\omega + i\eta + E_0)\right], \\
\rho_{j\sigma}^{\mathrm{rem}}(\omega) &= -\frac{1}{\pi}\operatorname{Im}\!\left[\alpha_{\mathrm{rem}}^2\, g_{00}^{\mathrm{rem}}(-\omega + i\eta + E_0)\right].
\end{aligned}
$$

连分数必须**从最深层 $a_M$ 反向回代**；若误写为正向递推，等价于将系数倒序构造另一个三对角矩阵（极点漂移，误差 $O(10^{-1})$）；若从 $M-1$ 开始初始化 $g=0$ 则丢弃 $a_M$，等价于截断主子块。

```python
def continued_fraction_g00(z, alphas: np.ndarray, betas: np.ndarray):
    """反向递归计算 [(z - H)^{-1}]_{00}，支持标量或整条频率网格数组 z。"""
    m_depth = len(alphas) - 1
    g = 1.0 / (z - alphas[m_depth])       # 最深层必须包含 a_M
    for m in range(m_depth - 1, -1, -1):
        g = 1.0 / (z - alphas[m] - betas[m] ** 2 * g)
    return g
```

## 数值结果与基准对照

### 核心数值汇总（$N=8,\ t=1,\ U=4,\ \eta=0.11$）

| 项目 | 数值结果 | 校验基准与说明 |
| --- | --- | --- |
| $(4,4)$ 基态能量 $E_0$ | $-4.60352629998920$ | 与独立 `eigsh` / 参考实现吻合至 $\sim 10^{-15}$，非简并（激发能隙 $0.3035$） |
| 谱跨度 $[E_{\min}, E_{\max}]$ | $[-4.6035,\ +20.6035]$ | 严格满足粒子–空穴恒等式 $E_{\max} = 4U - E_0$ |
| Lanczos 残差 $\norm{HV^\top - V^\top T}_\infty$ | $5.0 \times 10^{-16}$ | 取前 $M$ 完整列；以精确基态作起点时 $b_0 = 1.4\times 10^{-14}$ 第 1 步终止 |
| 化学势 $\mu$ | $2.00000000000000$ | 半满粒子–空穴对称精确值 $U/2 = 2$ |
| 加/减法谱权重 $w_{\mathrm{add}},\ w_{\mathrm{rem}}$ | $8.000000000000012$ / $8.000000000000010$ | 分别校验 $w_{\mathrm{add}} = 2N - \ev{N} = 8$ 与 $w_{\mathrm{rem}} = \ev{N} = 8$ |
| 64 条逐支矩校检（0 阶与 1 阶） | 全部达机器精度 | 验证 $\sum_k w_k = \alpha^2$ 与 $\sum_k w_k E_k = \mel{\Psi_0}{H}{\Psi_0}$ |
| $U=0$ 自由费米子基准（$N=8$） | $\max\abs{\Delta\rho} = 1.13\times 10^{-12}$ | 网格 $[-6,6]$ 共 $2001$ 点，相对峰值误差 $9.6\times 10^{-14}$ |

### $U=0$ 自由费米子解析基准

在无相互作用极限 $U=0$ 下，单粒子色散为 $\varepsilon_k = -2t\cos(2\pi k / N)$，总态密度存在闭合洛伦兹和表达式：

$$
\rho_{\mathrm{free}}(\omega) = 2 \sum_{k=0}^{N-1} \frac{1}{\pi}\frac{\eta}{(\omega - \varepsilon_k)^2 + \eta^2}.
$$

这一基准同时锁定跃迁振幅、周期边界 JW 相位、加/减支复频率符号、$\alpha^2$ 权重与展宽 $\eta$。如下图所示，$N=8$ 与 $N=6$ 的 Lanczos 连分数结果与解析曲线在全频段逐点重合，最大绝对偏差分别低至 $1.13\times 10^{-12}$ 与 $3.3\times 10^{-13}$。

![U=0 自由费米子基准对照：N=8 与 N=6 数值态密度与解析解最大偏差处于 1e-12 量级](/media/qcp/03-lanczos/benchmark-u0.webp)
*图 1：$U=0$ 无相互作用基准（$N=8$ 与 $N=6$）。下子图对数残差显示全频段偏差远低于 $10^{-10}$ 容差，验证了边界 JW 相位与连分数加减两支的复频率符号。*

### $U=4$ 半满总态密度与加/减法分解

打开排斥相互作用 $U=4$ 后，总态密度 $\rho(\omega-\mu)$ 关于费米面 $\omega=\mu=2$ 严格对称地分裂为下 Hubbard 带（减法谱 / ARPES 支，$\omega < \mu$）与上 Hubbard 带（加法谱 / IPES 支，$\omega > \mu$），费米能级处谱权被强烈压低，打开清晰的 Mott 能隙。

![N=8, U=4 半满 Hubbard 环总态密度及加减法谱分解](/media/qcp/03-lanczos/dos-u4.webp)
*图 2：$N=8,\ U=4,\ \eta=0.11$ 半满 Hubbard 环单粒子总态密度，蓝色阴影为减法谱（ARPES），红色阴影为加法谱（IPES），虚线标注化学势 $\omega=\mu=U/2$。*

### 从金属到 Mott 绝缘体（$U = 0 \to 8$）

固定 $N=8,\ \eta=0.11$，逐步增大在位排斥 $U$，费米能级处归一化态密度 $\rho(0)/\rho_{\max}$ 单调塌缩逾两个数量级：

| $U$ | $0$ | $2$ | $4$ | $6$ | $8$ |
| :---: | :---: | :---: | :---: | :---: | :---: |
| $\rho(0)/\rho_{\max}$ | $0.9904$ | $0.0930$ | $0.0275$ | $0.0130$ | $0.0071$ |

![Mott 转变：U=0 到 8 的态密度堆叠图与费米面态密度压低曲线](/media/qcp/03-lanczos/mott-transition.webp)
*图 3：左图为 $U = 0,2,4,6,8$ 的总态密度垂直偏移堆叠，可直观看到上下 Hubbard 带间距随 $U$ 线性拉开；右图为费米面比值 $\rho(0)/\rho_{\max}$ 的对数衰减曲线。*

### 能量收敛 vs 谱形收敛

基态能量是瑞利商的变分极值（一阶波函数误差自动抵消），而谱函数依赖整个激发谱中大量小权重极点的位置与留数。下图对比了 $N=8,\ U=4$ 下两者的步数收敛曲线：

![基态能量收敛速度与单粒子谱形收敛速度对比](/media/qcp/03-lanczos/convergence.webp)
*图 4：最低 Ritz 值在 $L=40$ 步已达 $5.5\times 10^{-7}$、$L=60$ 步达机器精度（$1.8\times 10^{-15}$）；而谱形在 $L=60$ 步仍与 $L=300$ 参考相差 $7.6\times 10^{-2}$，需推进至 $L=200$ 步才收敛到 $10^{-5}$ 量级。*

同样，预解式 $g_{00}(z)$ 的收敛快慢由复频率 $z$ 邻域的本征态密度决定：在 $z = -1.3+0.11i$（近旁 0.5 窗口内仅 46 个能级）仅 50 步误差即达 $2.6\times 10^{-9}$；而在谱密集区 $z = 5+0.11i$（同窗口含 325 个能级）需约 400 步才降至 $3.2\times 10^{-8}$。

## 物理解读与数值陷阱

:::note{title="简并基态下的平移捷径陷阱"}
对平移不变环，若基态唯一，则各格点局域谱全同，只需计算单个格点再乘以 $N$ 即可得到总态密度。但当 $N=8,\ U=0$ 半填充时，费米面 $\varepsilon_k = 0$ 处存在单粒子二重简并，导致多体基态 **4 重简并**。随机起点的 Lanczos 落入该简并子空间内的任意线性组合，一般不再是平移算符 $\hat{T}$ 的本征态（实测 $\abs{\mel{\Phi_0}{\hat{T}}{\Phi_0}} = 0.18 < 1$），从而破坏格点占据均匀性。此时若盲目使用“单格点 $\times N$”捷径，得到 $w_{\mathrm{add}} = 6.40,\ w_{\mathrm{rem}} = 9.60$（显著偏离精确值 $8$），而两者之和仍精确等于 $16$——**仅检验总求和规则无法察觉错误，必须将加、减两支权重分别校验**，或在简并情形下显式对全部格点求和。相反，$N=6,\ U=0$（闭壳层）与 $N=8,\ U=4$（相互作用打开简并）基态唯一、平移重叠为 $1.0$，捷径安全成立。
:::

另外，关于数值求和规则的积分验证：在有限窗口 $[-8,8]$ 上直接数值积分 $\int \rho(\omega)\dd\omega$ 会因洛伦兹长尾截断产生约 $O(\eta/G)$ 的系统缺额（将积分半宽扩展至 $G=160$ 时积分升至 $15.9930$，而精确极点留数之和在机器精度上恒为 $16$）。

## 验证与工程要点

- **123 条内建自检 + 8 类对抗测试**：覆盖查找表双射、$4^N$ 维反对易关系 $\{c_{i\sigma}, c_{j\sigma}^\dagger\} = \delta_{ij}$、与稀疏求解器 `spsolve` 逐点比对、64 条逐支矩校验及平移算符对易检验。对抗测试故意破坏边界 JW 符号、正向递归连分数、丢弃最深层 $a_M$、漏乘 $\alpha^2$ 与翻转减法谱频率符号，验证所有缺陷均被对应检查捕获（并实证：翻转减法谱频率符号会使谱镜像错误，求和规则几乎无感，唯有 $U=0$ 基准能一击命中）。
- **零漂移性能优化**：通过 `cProfile` 定位到重正交循环内约 10 万次冗余 `np.asarray` 拷贝占去近半耗时；改用预分配数组切片视图后，全流程从 $54.7\text{ s}$ 缩短至 $16.6\text{ s}$（提速 $3.3\times$），且 Lanczos 系数矩阵与全部输出数据逐位不变。
