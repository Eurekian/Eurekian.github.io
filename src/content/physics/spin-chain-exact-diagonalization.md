---
title: 三格点开链 Heisenberg 模型
description: 用纯 NumPy 的 kron 直积与升降算符展开构建三格点自旋-1/2 开链海森堡模型哈密顿量并严格对角化——求解全部本征值、简并度与基态总自旋，推导 (S, S13) 解析扇区分解，剖析简并子空间期望的幺正不变性与 11 项零依赖单元测试
pubDate: 2026-09-16
tags:
  - 计算物理
  - 严格对角化
  - Python
  - 量子力学
series: quantum-computational-physics
seriesOrder: 1
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/01-spin-chain-ed
draft: false
---

## 问题与模型

考虑三格点自旋-$1/2$ 开链的最近邻反铁磁 Heisenberg 模型（$J = 1,\ \hbar = 1$）：

$$
H = J \left( \mathbf{S}_1 \cdot \mathbf{S}_2 + \mathbf{S}_2 \cdot \mathbf{S}_3 \right),
$$

全希尔伯特空间为三个单点二维空间的直积，维数 $\dim \mathcal{H} = 2^3 = 8$。本篇作为整个计算物理专题的起点，仅依赖 **NumPy**（`np.kron` 构建多体算符 + `np.linalg.eigh` 厄米对角化，不引入 `scipy`），完整求解并校验：

1. 全部本征值及其简并度，并核对维数之和 $\sum g = 2^3 = 8$；
2. 基态能量 $E_0$ 及基态简并度 $g_0$；
3. 基态子空间的总自旋平方期望 $\ev{S_{\mathrm{tot}}^2}$ 与总自旋量子数 $S$。

## 方法与核心实现

### 基矢直积顺序与单点算符嵌入

多体空间的计算机表示本质上是一种编码约定。固定格点 1 位于 `kron` 链最左端，直积基矢 $\ket{s_1 s_2 \cdots s_n}$ 对应的行指标为

$$
\mathrm{row} = s_1 2^{n-1} + s_2 2^{n-2} + \cdots + s_n, \qquad s_k \in \{0, 1\},
$$

其中 $0$ 表示 $\ket{\uparrow} = (1,0)^\top$（$S^z = +\tfrac{1}{2}$），$1$ 表示 $\ket{\downarrow} = (0,1)^\top$（$S^z = -\tfrac{1}{2}$）。单点算符 $O$ 嵌入到第 $k$ 个格点（$0$-indexed）的形式为

$$
O^{(k)} = \underbrace{I \otimes \cdots \otimes I}_{k} \otimes\, O \,\otimes \underbrace{I \otimes \cdots \otimes I}_{n-1-k}.
$$

只要所有算符共享同一个嵌入函数，直积顺序本身只对应一次相似变换，不影响本征谱；真正危险的是不同算符（如 $H$ 与 $S_{\mathrm{tot}}^2$）无意间采用了不一致的顺序，悄悄破坏对易关系 $\comm{H}{S_{\mathrm{tot}}^2} = 0$。因此单元测试中专门构造**元素互异的复矩阵探针**与显式 `np.kron` 逐项比对，将编码约定彻底锁死。

### 升降算符展开与核心代码

任意两点 $(i, j)$ 的自旋标量积采用升降算符展开：

$$
\mathbf{S}_i \cdot \mathbf{S}_j = S_i^z S_j^z + \frac{1}{2}\left( S_i^+ S_j^- + S_i^- S_j^+ \right),
$$

其中 $S^\pm = S^x \pm i S^y$ 分别为实矩阵 $\begin{pmatrix}0&1\\0&0\end{pmatrix}$ 与 $\begin{pmatrix}0&0\\1&0\end{pmatrix}$。这一写法在数学上与 $\sum_\alpha S_i^\alpha S_j^\alpha$ 完全等价，同时具备两个优势：其一，物理图像清晰——$S^z S^z$ 为 Ising 对角项，$S^\pm S^\mp$ 为保持总 $S_{\mathrm{tot}}^z$ 守恒的自旋翻转项；其二，避免反复处理 $\sigma^y$ 的复相位，并让哈密顿量（遍历最近邻键）与总自旋平方 $S_{\mathrm{tot}}^2$（遍历全部位点对 $i < j$）复用同一底层构造器。

```python
_PAULI_MATRICES: dict[str, np.ndarray] = {
    "x": np.array([[0.0, 1.0], [1.0, 0.0]], dtype=complex),
    "y": np.array([[0.0, -1.0j], [1.0j, 0.0]], dtype=complex),
    "z": np.array([[1.0, 0.0], [0.0, -1.0]], dtype=complex),
}

def single_site_spin_operator(axis: str) -> np.ndarray:
    """返回单点自旋-1/2 算符（2x2 complex，模块级缓存、幂等）。"""
    if axis in _SINGLE_SITE_OPERATOR_CACHE:
        return _SINGLE_SITE_OPERATOR_CACHE[axis]
    if axis in _PAULI_MATRICES:
        op = 0.5 * _PAULI_MATRICES[axis]
    elif axis == "+":
        op = 0.5 * (_PAULI_MATRICES["x"] + 1.0j * _PAULI_MATRICES["y"])
    elif axis == "-":
        op = 0.5 * (_PAULI_MATRICES["x"] - 1.0j * _PAULI_MATRICES["y"])
    else:
        raise ValueError(f"不支持的轴名: {axis!r}")
    _SINGLE_SITE_OPERATOR_CACHE[axis] = op
    return op
```

单点嵌入从 $1 \times 1$ 单位元出发单循环累积 `kron`；`OpenSpinChain` 类以惰性缓存方式构造 $H$、$S_{\mathrm{tot}}^2$ 与本征分解，并用 `np.sum(terms, axis=0)` 做数组化归约：

```python
def embed_site_operator(
    single_op: np.ndarray, site_index: int, num_sites: int
) -> np.ndarray:
    """将 2x2 算符嵌入 num_sites 站点直积空间（0 号在最左）。"""
    identity = np.eye(2, dtype=complex)
    embedded = np.eye(1, dtype=complex)
    for pos in range(num_sites):
        factor = single_op if pos == site_index else identity
        embedded = np.kron(embedded, factor)
    return embedded
```

### 容易忽略的三处细节

:::warning{title="实现中的三处关键细节"}
1. **`eigh` 的三个返回约定**：`np.linalg.eigh(H)` 返回 `(w, v)`，其中本征值 `w` **严格升序**（因此首组即基态，可做 $O(n)$ 单遍容差分组）；本征向量按**列**存放（基态子空间是列切片 `v[:, :g]`，误取行切片是常见错误）；简并子空间内的具体基矢由 LAPACK 任意选取，任何依赖单条基矢具体形状的代码都是脆弱的。
2. **简并子空间期望的幺正不变性**：因为 $\comm{H}{S_{\mathrm{tot}}^2} = 0$，记基态子空间投影算符为 $P = \sum_{k=1}^{g}\ket{\psi_k}\bra{\psi_k}$，则算术平均期望
   $$\ev{S_{\mathrm{tot}}^2}_{\mathrm{sub}} = \frac{1}{g}\sum_{k=1}^{g}\mel{\psi_k}{S_{\mathrm{tot}}^2}{\psi_k} = \frac{1}{g}\operatorname{Tr}(P S_{\mathrm{tot}}^2 P)$$
   在子空间内任意幺正旋转 $U$ 下严格不变（测试中以随机 QR 幺正矩阵旋转基矢验证偏差 $<10^{-10}$），也消除了 LAPACK 选基带来的舍入抖动。同时应注意不能将归一化投影算符混作纯态波函数。
3. **总自旋平方的矩阵乘法与浮点零能级**：构造 $S_{\mathrm{tot}}^2 = \sum_{i,\alpha} (S_i^\alpha)^2 + 2\sum_{i<j}\mathbf{S}_i\cdot\mathbf{S}_j$ 时，第一项须对嵌入算符执行矩阵乘法 `O @ O`；此外 $E = 0$ 本征值在数值对角化后表现为 $\sim -10^{-18}$ 的浮点杂散值，必须按容差（如 `atol = 1e-10`）增量维护组均值，严禁浮点 `==` 比较。
:::

## 数值结果与解析对照

### 逐项数值校验表

| 物理量 / 自检项 | 数值结果 | 解析值 | 判定 |
| --- | --- | --- | :---: |
| 本征值集合（升序） | $-1$（2 重）、$0$（2 重）、$+1/2$（4 重） | 同左 | PASS |
| 维数核对 $\sum g$ | $2 + 2 + 4 = 8 = 2^3$ | $8$ | PASS |
| 基态能量 $E_0$ | $-1.000000000000$ | $-1$ | PASS |
| 基态简并度 $g_0$ | $2$ | $2$ | PASS |
| 基态 $\ev{S_{\mathrm{tot}}^2}$ | $0.750000000000$（子空间平均）$\Rightarrow S = 1/2$ | $3/4$ | PASS |
| 厄米性 $\max\abs{H - H^\dagger}$ | $0.0$（$< 10^{-12}$） | $0$ | PASS |
| 哈密顿量迹 $\operatorname{Tr} H$ | $0.0$（$< 10^{-12}$） | $0$ | PASS |
| 守恒量 $\max\abs{\comm{H}{S_{\mathrm{tot}}^2}}$ | $0.0$（$< 10^{-12}$） | $0$ | PASS |
| 两格点退化极限（$n=2$） | $-3/4$（1 重）、$+1/4$（3 重） | 单重态 / 三重态 | PASS |

### $(S, S_{13})$ 扇区完整谱分解

利用两端格点 $1, 3$ 的复合自旋 $\mathbf{S}_{13} = \mathbf{S}_1 + \mathbf{S}_3$（取 $S_{13} \in \{0, 1\}$），8 维希尔伯特空间完全分解为三个好量子数扇区：

| 复合自旋 $S_{13}$ | 总自旋 $S$ | $\ev{S_{\mathrm{tot}}^2} = S(S+1)$ | 能量 $E = \tfrac{1}{2}[S(S+1) - S_{13}(S_{13}+1) - \tfrac{3}{4}]$ | 简并度 $2S+1$ |
| :---: | :---: | :---: | :---: | :---: |
| $1$ | $1/2$ | $3/4$ | $-1$（基态） | $2$ |
| $0$ | $1/2$ | $3/4$ | $0$ | $2$ |
| $1$ | $3/2$ | $15/4$ | $+1/2$ | $4$ |

### 主程序运行输出

```text
自检（Self-checks，三站点链）
--------------------------------------------------------------
  厄米性 max|H-H^dag|             = 0.000e+00   [PASS]
  迹 Tr H（解析值 0）                = +0.000e+00   [PASS]
  守恒量 max|[H,S_tot^2]|         = 0.000e+00   [PASS]
  谱 vs 解析 {(-1,2),(0,2),(1/2,4)} 得到 3 组   [PASS]
  自检小结： 全部通过

==============================================================
 自旋-1/2 开链谱分析报告（最近邻海森堡模型，hbar = 1）
==============================================================
 链长 n = 3，交换耦合 J = +1，Hilbert 空间维数 = 8

(a) 全部本征值及简并度（升序）：
        #        本征值 E            简并度 g
       1     -1.000000000000        2
       2     -0.000000000000        2
       3     +0.500000000000        4
    维数核对：sum(g) = 8 = 2^3 （一致）

(b) 基态能量 E0 = -1.000000000000，简并度 g0 = 2

(c) 基态 <S_tot^2> = 0.750000000000（简并基态子空间内 2 条基矢平均）
    由 S(S+1) = <S_tot^2> 推断总自旋量子数 S = 0.500000
```

注：`-0.000000000000` 来自 `eigh` 求得 $E=0$ 能级时残留的 $\sim -10^{-18}$ 浮点杂散值，在 $10^{-10}$ 容差内正确归为同一重数为 $2$ 的零能级。

## 物理解读

由于开链中格点 1 与格点 3 之间没有直接键，将总自旋 $\mathbf{S}_{\mathrm{tot}} = \mathbf{S}_{13} + \mathbf{S}_2$ 展开并代入单点自旋-$1/2$ 恒等式 $\mathbf{S}_k^2 = \tfrac{3}{4}$，可得闭合代数关系：

$$
\begin{aligned}
\mathbf{S}_{\mathrm{tot}}^2 &= (\mathbf{S}_{13} + \mathbf{S}_2)^2 = \mathbf{S}_{13}^2 + \mathbf{S}_2^2 + 2\,\mathbf{S}_2\cdot(\mathbf{S}_1 + \mathbf{S}_3), \\
H &= \mathbf{S}_1\cdot\mathbf{S}_2 + \mathbf{S}_2\cdot\mathbf{S}_3 = \frac{1}{2}\left( \mathbf{S}_{\mathrm{tot}}^2 - \mathbf{S}_{13}^2 - \frac{3}{4} \right).
\end{aligned}
$$

这揭示了一个清晰的反铁磁物理图景：由于开链是**二分格（无几何阻挫）**，为同时极小化两条反铁磁键 $(1,2)$ 与 $(2,3)$ 的能量，两端格点 1 与 3 倾向于**相互平行**（耦合成三重态 $S_{13}=1$），再整体与中间格点 2 **反平行**（耦合成总自旋 $S=1/2$ 双重态），从而取得最低能量 $E_0 = -1$；相反，全部自旋平行排列的铁磁态 $S=3/2$ 对应最高能级 $+1/2$。

总自旋守恒 $\comm{H}{S_{\mathrm{tot}}^2} = 0$（数值验证为 $0.0$）保证了各能级按 $2S+1$ 重简并出现。同样地，将链长设为 $n = 2$ 时模型自动退化为二聚体 $H = \mathbf{S}_1\cdot\mathbf{S}_2 = \tfrac{1}{2}(S_{\mathrm{tot}}^2 - \tfrac{3}{2})$，精确重现单重态 $E = -3/4$（1 重）与三重态 $E = +1/4$（3 重）。

## 验证与工程要点

- **零第三方依赖的 11 项单元测试**：仅使用 NumPy 与标准库，涵盖单点算符平方、手写期望矩阵解耦的对易关系 $\comm{S^z}{S^\pm} = \pm S^\pm$、互异复矩阵探针嵌入检验、解析谱对照、随机幺正旋转下的基态子空间 $\ev{S_{\mathrm{tot}}^2}$ 不变性、缓存对象同一性（`is` 判定）以及链长输入边界校验（显式排除 `bool` 作为 `int` 子类的静默放行，拒绝非整数浮点 `2.9` 静默截断）。
- **可扩展编程习惯**：单点算符模块级缓存、`OpenSpinChain` 惰性构建、矩阵块数组化归约、`np.vdot` 一步复共轭内积以及 `O(n)` 增量式容差分组，为后续大维度严格对角化与张量网络项目打下清晰的工程规范；两格点退化极限同步计入主脚本退出码门控。
