---
title: 2×3 梯子扩展 Hubbard 模型精确对角化
description: 用 12 位整数半区编码、Jordan–Wigner 费米子符号与 U(1)×U(1) 粒子数分块（49 块，最大 400 维）对角化 2×3 开边界梯子扩展 Hubbard 模型，系统计算低能谱、局域占据、自旋与密度关联、总自旋及自旋/电荷能隙
pubDate: 2026-09-22
tags:
  - 计算物理
  - 严格对角化
  - Hubbard 模型
  - Python
series: quantum-computational-physics
seriesOrder: 2
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/02-hubbard-ladder-ed
draft: false
---

## 问题与模型

在 $2 \times 3$ 开边界双腿梯子（共 $N = 6$ 个格点、$7$ 条最近邻键：沿 $x$ 方向 $4$ 条腿键、沿 $y$ 方向 $3$ 条横档键）上研究扩展 Hubbard 模型：

```text
0 --- 1 --- 2    上腿 (y = 0)
|     |     |
3 --- 4 --- 5    下腿 (y = 1)
```

哈密顿量为

$$
H = -t \sum_{\langle i,j \rangle, \sigma} \left( c_{i\sigma}^\dagger c_{j\sigma} + \mathrm{h.c.} \right) + U \sum_{i=0}^{5} n_{i\uparrow} n_{i\downarrow} + V \sum_{\langle i,j \rangle} n_i n_j - \mu \sum_{i,\sigma} n_{i\sigma},
$$

其中 $n_i = n_{i\uparrow} + n_{i\downarrow}$，固定主计算参数为 $t = 1.0,\ U = 4.0,\ V = 1.0,\ \mu = 4.0$。

全 Fock 空间维数为 $4^6 = 4096$；直接构造并稠密对角化 $4096 \times 4096$ 矩阵既耗内存又掩盖物理结构。由于跃迁项保持自旋投影且相互作用项仅依赖占据数，满足

$$
\comm{H}{\hat{N}_\uparrow} = \comm{H}{\hat{N}_\downarrow} = 0,
$$

因此全空间自然按 $U(1) \times U(1)$ 守恒量 $(N_\uparrow, N_\downarrow)$ 拆分为 $7 \times 7 = 49$ 个独立子块，各块维数为

$$
\dim(N_\uparrow, N_\downarrow) = \binom{6}{N_\uparrow}\binom{6}{N_\downarrow}, \qquad \sum_{N_\uparrow, N_\downarrow} \dim(N_\uparrow, N_\downarrow) = 4096,
$$

其中最大的半填充扇区 $(3,3)$ 维数仅为 $\binom{6}{3}^2 = 400$。我们在纯 NumPy 环境下逐块构建并对角化，完整求解半填充低能谱、全系统最低 20 态、局域占据与双占据、键上自旋与密度关联、总自旋 $\ev{S_{\mathrm{tot}}^2}$ 以及自旋/电荷能隙。

## 方法与核心实现

### 12 位半区比特编码与 $O(1)$ 查找表

每个多体 Fock 基矢编码为一个 12 位无符号整数 $s = (s_\uparrow \ll 6) \mid s_\downarrow$：模式 $0\text{--}5$ 对应 $\uparrow$ 自旋（格点 $0\text{--}5$），模式 $6\text{--}11$ 对应 $\downarrow$ 自旋，产生算符按模式号升序（Jordan–Wigner 有序）排列：

$$
\ket{s} = \left(c_{0\uparrow}^\dagger\right)^{n_{0\uparrow}} \cdots \left(c_{5\uparrow}^\dagger\right)^{n_{5\uparrow}} \left(c_{0\downarrow}^\dagger\right)^{n_{0\downarrow}} \cdots \left(c_{5\downarrow}^\dagger\right)^{n_{5\downarrow}} \ket{\mathrm{vac}}.
$$

相比交错位序，采用「$\uparrow$ 半区 + $\downarrow$ 半区」有三个显著优势：
1. 扇区判定只需对两个 6 位半区分别做 `bit_count()`；
2. 自旋翻转（$\uparrow \leftrightarrow \downarrow$）仅需一条位交换运算，便于检验块简并 $E_0(a,b) = E_0(b,a)$；
3. 同自旋跃迁的 Jordan–Wigner 弦完全落在同一 6 位半区内，掩码简洁清晰。

每个 $(N_\uparrow, N_\downarrow)$ 扇区维护升序基矢数组 `state_at` 与反向哈希表 `index_of`；构建哈密顿量时外层遍历 $7 \text{ 键} \times 2 \text{ 自旋} \times 2 \text{ 方向} = 28$ 个跃迁项、内层扫描扇区基矢，单块时间复杂度为 $O(28 \cdot \dim)$，避免 $O(\dim^2)$ 双重枚举。

### Jordan–Wigner 符号与跃迁实现

在 JW 有序下，单模式湮灭 $c_p$ 与产生 $c_p^\dagger$ 穿过模式号严格小于 $p$ 的所有占据态，产生符号 $(-1)^{\operatorname{popcount}(s \,\&\, (2^p - 1))}$。对于跃迁算符 $c_p^\dagger c_q$（先湮灭 $q$ 再产生 $p$），前后两次穿过的公共低位相互抵消，设 $m = \min(p,q),\ M = \max(p,q)$，总符号化简为严格开区间 $(m, M)$ 内的占据奇偶性：

$$
\operatorname{sgn}\!\left(c_p^\dagger c_q \ket{s}\right) = (-1)^{\operatorname{popcount}(s \,\&\, \mathrm{between}(p, q))}.
$$

```python
def hop(
    state: int, target_mode: int, source_mode: int
) -> tuple[int, int] | None:
    """跃迁算符 c†_{target} c_{source}（化简开区间 JW 符号版）。"""
    if target_mode == source_mode:
        return (state, 1) if (state >> source_mode) & 1 else None
    if ((state >> source_mode) & 1) == 0 or ((state >> target_mode) & 1) == 1:
        return None
    lo, hi = min(source_mode, target_mode), max(source_mode, target_mode)
    between_mask = ((1 << hi) - 1) ^ ((1 << (lo + 1)) - 1)
    sign = -1 if (state & between_mask).bit_count() & 1 else 1
    new_state = (state | (1 << target_mode)) ^ (1 << source_mode)
    return (new_state, sign)
```

为了防止手推公式在端点归属上出错，我们在**全部 $2^{12} = 4096$ 个态 $\times$ 全部 $12 \times 12 = 144$ 个有序模式对**（共计 $589{,}824$ 组）上将 `hop` 与「先调 `annihilate` 再调 `create`」的复合版本穷举比对，零误差一致。而跨半区的两体算符（如 $S_i^+ S_j^-$）一律由初等算符**从右到左**逐次复合，杜绝手推两体费米子符号。

### 三个容易踩坑的细节

:::warning{title="实现中的三处关键陷阱"}
1. **空间置换对称性必须带 JW 逆序相位**：校验腿交换或镜像对称 $U_P H U_P^\top = H$ 时，格点置换会重排产生算符串，产生由占据模式逆序数决定的相位 $U_P\ket{s} = (-1)^{\mathrm{inv}(\pi_s)}\ket{Ps}$。若使用纯 $0/1$ 置换矩阵，会在完全正确的 $H$ 上误报高达 $\sim 2t$ 的对称破缺。
2. **双占据格点的局域自旋平方为零**：单格点自旋平方满足 $\mathbf{S}_i^2 = \tfrac{3}{4}(n_i - 2 n_{i\uparrow}n_{i\downarrow})$ 而非 $\tfrac{3}{4} n_i$——双占据格点受泡利不相容原理阻断，局域自旋为 $0$。若误用 $\tfrac{3}{4} n_i$，在 $D = 0.1309$ 的基态上会使 $\ev{S_{\mathrm{tot}}^2}$ 虚增 $9D \approx 1.178$，偏离合法的 $S(S+1)$ 量子化网格。
3. **厄米性只是必要条件**：成对枚举 $(i \to j)$ 与 $(j \to i)$ 可确保 $\max\abs{H - H^\top} = 0$，但无法检测整体漏键或 $t$ 变号，必须结合自由费米子解析谱与独立参照谱做闭环检验。
:::

## 数值结果

固定参数 $t = 1.0,\ U = 4.0,\ V = 1.0,\ \mu = 4.0$，全部结果保留 12 位有效数字（所有 49 块矩阵厄米性缺陷均为 $0.0$）。

### 半填充 $(3,3)$ 块低能谱与全系统最低 21 态

$(3,3)$ 块基态唯一（简并度 $g = 1$），最低 8 个本征值为：

$$
\begin{aligned}
E_{1\text{--}4}^{(3,3)} &= -21.2960591713,\ -20.7979017496,\ -20.3403188753,\ -20.1893052074, \\
E_{5\text{--}8}^{(3,3)} &= -20.0424800671,\ -19.9229458473,\ -19.9050070527,\ -19.6957603870.
\end{aligned}
$$

将全部 49 个块的本征谱合并排序（按重数统计至第 20 态，为保持简并簇完整将第 10 簇整簇纳入，共 21 态）：

| 簇序 | 能量 $E$ | 总重数 | $(N_\uparrow, N_\downarrow)$ 块来源拆分 | 多重态归属 |
| :---: | :---: | :---: | --- | --- |
| 1 | $-21.2960591713$ | 1 | $(3,3)\times 1$ | $N=6,\ S=0$ 单重态 |
| 2 | $-20.7979017496$ | 3 | $(2,4)\times 1 + (3,3)\times 1 + (4,2)\times 1$ | $N=6,\ S=1$ 三重态 |
| 3 | $-20.5418983779$ | 2 | $(2,3)\times 1 + (3,2)\times 1$ | $N=5,\ S=1/2$ 二重态 |
| 4 | $-20.3403188753$ | 3 | $(2,4)\times 1 + (3,3)\times 1 + (4,2)\times 1$ | $N=6,\ S=1$ 三重态 |
| 5 | $-20.1893052074$ | 1 | $(3,3)\times 1$ | $N=6,\ S=0$ 单重态 |
| 6 | $-20.0864722058$ | 2 | $(2,3)\times 1 + (3,2)\times 1$ | $N=5,\ S=1/2$ 二重态 |
| 7 | $-20.0424800671$ | 1 | $(3,3)\times 1$ | $N=6,\ S=0$ 单重态 |
| 8 | $-19.9729015211$ | 2 | $(2,3)\times 1 + (3,2)\times 1$ | $N=5,\ S=1/2$ 二重态 |
| 9 | $-19.9229458473$ | 3 | $(2,4)\times 1 + (3,3)\times 1 + (4,2)\times 1$ | $N=6,\ S=1$ 三重态 |
| 10 | $-19.9050070527$ | 3 | $(2,4)\times 1 + (3,3)\times 1 + (4,2)\times 1$ | $N=6,\ S=1$ 三重态 |

### 基态局域观测量、键关联与能隙

对半填充 $(3,3)$ 唯一基态，格点按梯子几何分为 $4$ 个角格点（$0,2,3,5$，配位数 $z=2$）与 $2$ 个中间格点（$1,4$，配位数 $z=3$）：

| 观测量 | 角格点 / 腿键 | 角横档 $(0,3),(2,5)$ | 中格点 / 中横档 $(1,4)$ |
| --- | :---: | :---: | :---: |
| 局域电子密度 $\ev{n_i}$ | $1.05173565597$ | — | $0.896528688051$ |
| 局域磁化 $\ev{S_i^z}$ | $0$（$\sim 10^{-17}$） | — | $0$（$\sim 10^{-17}$） |
| 局域双占据 $\ev{n_{i\uparrow}n_{i\downarrow}}$ | $0.152695924265$ | — | $0.0871704236959$ |
| 自旋关联 $\ev{\mathbf{S}_i\cdot\mathbf{S}_j}$ | $-0.318896993141$（4 条腿键） | $-0.241974760895$ | $-0.106762848420$ |
| 密度关联 $\ev{n_i n_j}$ | $0.816552412512$ | $1.00363211028$ | $0.780971028100$ |
| 连通密度关联 $\ev{n_i n_j} - \ev{n_i}\ev{n_j}$ | $-0.126358775315$ | $-0.102515779766$ | $-0.0227926603981$ |

整体静态量与激发能隙汇总如下：

| 物理量 | 定义 | 数值结果 | 校验备注 |
| --- | --- | :---: | --- |
| 平均双占据 $D$ | $\frac{1}{6}\sum_i \ev{n_{i\uparrow}n_{i\downarrow}}$ | $0.130854090742$ | 明显低于无相互作用值 $0.25$ |
| 总自旋平方 $\ev{S_{\mathrm{tot}}^2}$ | 双路线直构造对比 | $2.559 \times 10^{-17} \Rightarrow S = 0$ | 路线 A/B 矩阵差 $0.0$ |
| 自旋能隙 $\Delta_s$ | $E_0(2,4) - E_0(3,3)$ | $0.498157421668$ | $\mu=0$ 重算偏差 $1.73\times 10^{-14}$ |
| 电荷能隙 $\Delta_c$ | $E_0(3,4) + E_0(3,2) - 2E_0(3,3)$ | $2.27258062644$ | $\mu=0$ 重算偏差 $3.38\times 10^{-14}$ |

## 物理解读

1. **半填充自旋单态与 $SU(2)$ 多重态结构**：$(3,3)$ 基态非简并（$g=1$）、$\ev{S_{\mathrm{tot}}^2} = 0$ 且各点 $\ev{S_i^z}=0$，是典型的反铁磁自旋单态。全谱第一激发簇为能量 $-20.7979017496$ 的三重态，精准拆分为 $(2,4),(3,3),(4,2)$ 三个 $S^z$ 分量，其与基态之差恰好给出有限尺寸自旋能隙 $\Delta_s = 0.498157$。
2. **关联驱动的电荷绝缘体**：电荷能隙 $\Delta_c = 2.272581 \gg \Delta_s$，由在位排斥 $U=4$ 主导并被最近邻排斥 $V=1$ 进一步抬高。由于 $\Delta_s$ 与 $\Delta_c$ 的粒子数组合中 $N_{\mathrm{tot}}$ 精确抵消（$6-6=0$ 与 $7+5-12=0$），两者严格独立于化学势 $\mu$。
3. **为何腿键关联强于横档键**：在当前参数下，反铁磁关联按绝对值排序为**腿键（$0.3189$）$>$ 角横档（$0.2420$）$>$ 中横档（$0.1068$）**，连通密度关联呈现完全相同的次序。这是因为最近邻排斥 $V=1$ 将电子从高配位中间格点（$z=3$）推向低配位角格点（$z=2$），导致 $\ev{n_{\text{角}}} = 1.052 > \ev{n_{\text{中}}} = 0.897$；中间格点更“空”且局域磁矩偏小，使中横档 $(1,4)$ 的反铁磁关联显著减弱。这一现象表明，开边界梯子在 $V>0$ 时不能先验假设横档必然强于腿键。

## 验证与工程要点

- **三层交叉验证**：
  1. **自由费米子解析基准**：在 $U=V=0$ 极限下，$2\times 3$ 梯子单粒子能级具有闭合解 $\varepsilon_{mn} = -t\,[2\cos(m\pi/4)+2\cos(n\pi/3)]$（即 $\{\pm(1+\sqrt{2}), \pm 1, \pm(\sqrt{2}-1)\}$），多体谱与组合和精确吻合。
  2. **独立参照与对称性校验**：测试端采用**交错位序**独立构造 $4096$ 维蛮力参照谱，与 $49$ 块合并谱逐本征值一致；腿交换、左右镜像（含 JW 逆序相位）及自旋翻转块简并全部通过。
  3. **9 类变异测试（M1–M9）**：故意注入漏方向、错符号、去 $V$ 项、错误单格点 $S_i^2$ 公式等缺陷，确保每类变异均能被至少一项非平凡校检可靠捕获。
- **纯 NumPy 高效运行**：仅依赖 Python 标准库与 NumPy，在 Apple Silicon 上构造全部 49 块耗时约 $0.015\text{ s}$、全部对角化约 $0.033\text{ s}$、全套观测量与自检总计约 $0.10\text{ s}$。
