---
title: J₁–J₂ XXZ 链的 MPO 与 MPS
description: 用有限状态机（FSM）构造 J₁–J₂ XXZ 链的最小键维矩阵乘积算符（MPO，D=5 与 D=8），证明算符 Schmidt 秩最优性，实现 MPO 逐格点作用与 MPS 左正则分解，剖析周期边界 trace 形式为何结构性失效，并解析检验一维自旋-1 AKLT 态与边缘自旋-1/2 简并
pubDate: 2026-10-27
tags:
  - 计算物理
  - MPO
  - MPS
  - 张量网络
  - AKLT
  - Python
series: quantum-computational-physics
seriesOrder: 6
math: true
githubUrl: https://github.com/Eurekian/quantum-computational-physics/tree/main/06-mpo-mps-xxz
draft: false
---

## 问题与模型

传统超块 DMRG（第 5 讲）把算符与波函数耦合在块矩阵中；现代张量网络语言则将两者优雅解耦为 **矩阵乘积态（MPS）** 与 **矩阵乘积算符（MPO）**：

$$
\ket{\psi} = \sum_{\{s_j\}} A^{[1] s_1} A^{[2] s_2} \cdots A^{[N] s_N} \ket{s_1 s_2 \cdots s_N}, \qquad
\hat{H} = \mathbf{e}_{\mathrm{start}}^\top W^{[1]} W^{[2]} \cdots W^{[N]} \mathbf{e}_{\mathrm{end}}.
$$

本篇以 $J_1\text{--}J_2$ XXZ 链与自旋-$1$ AKLT 链为载体，系统实践有限状态机（FSM）构造最小键维 MPO、MPO 逐格点作用在波函数上、典型量子态的左正则 MPS 分解、周期边界（PBC）MPO 构造以及 AKLT 母哈密顿量验证。

## 方法与核心实现

### 有限状态机（FSM）与最小键维 MPO

将局域张量 $W[a_{\mathrm{from}}, s_{\mathrm{out}}, s_{\mathrm{in}}, a_{\mathrm{to}}]$ 视作以 $2\times 2$ 局域算符为边权的有向图（有限状态机）：每一条从起点 `start` 走到终点 `end` 的长度为 $N$ 的路径，恰好对应哈密顿量中的一个算符乘积项。

- **最近邻（$J_2=0$）**：需 $1$ 个起点、$3$ 个等待态（分别对应已发射 $S^x, S^y, S^z$）与 $1$ 个终点，键维 $D_{\mathrm{mpo}} = 5$；路径总数严格为 $3(N-1)$。
- **含次近邻（$J_2 \neq 0$）**：朴素做法为 $J_1$ 与 $J_2$ 各开独立通道，需 $D = 2 + 3(1+2) = 11$；让 $J_1$ 与 $J_2$ **共用第一等待态** `wait1`（发射 $S^\alpha$ 后既可直接用 $J_1 S^\alpha$ 完成最近邻项，也可放单位算符 $I$ 进入 `wait2` 再用 $J_2 S^\alpha$ 完成次近邻项），可将键维压缩至 **$D_{\mathrm{mpo}} = 8$**。

![J2=0（D=5）与 J1-J2（D=8）的 MPO 有限状态机示意图](/media/qcp/06-mpo-mps/mpo-automata.webp)
*图 1：最近邻 Heisenberg 链（$D_{\mathrm{mpo}}=5$）与次近邻 $J_1\text{--}J_2$ 链（共用等待态最小构造 $D_{\mathrm{mpo}}=8$）的有限状态机结构。*

通过直接计算哈密顿量在体切口处的**算符 Schmidt 秩**（构造无关下界），实测得 $J_2=0$ 体切口秩为 $5$、$J_2 \neq 0$ 体切口秩为 $8$，严格证明了上述 FSM 构造的键维最小性（推广至 $r_{\max}=3$ 时最小键维同样精确命中 $D = 2 + 3 r_{\max} = 11$）。以边表 `Edge` 作为唯一真源派生 $W$ 张量与路径计数：

```python
def _j1j2_minimal_edges(J1: float, J2: float, delta: float):
    """最小键维 D=8 的 J1-J2 FSM 边表（共用 wait1 等待态）。"""
    edges = [Edge(0, 0, "I", 1.0)]
    for i, axis in enumerate(("x", "y", "z")):
        k1, k2 = 1 + 2 * i, 2 + 2 * i
        c1 = J1 * (delta if axis == "z" else 1.0)
        c2 = J2 * (delta if axis == "z" else 1.0)
        edges += [
            Edge(0, k1, f"S{axis}", 1.0),
            Edge(k1, 7, f"S{axis}", c1),      # 最近邻直接完成
            Edge(k1, k2, "I", 1.0),           # 隔一格传给次近邻
            Edge(k2, 7, f"S{axis}", c2),
        ]
    edges.append(Edge(7, 7, "I", 1.0))
    return edges
```

### 为什么周期边界不能直接对 $W$ 取迹

:::warning{title="周期边界（PBC）MPO 的结构性陷阱"}
若试图模仿平移不变 MPS，直接对最近邻 $D=5$ 自动机取 $\operatorname{Tr}(W^N)$：
1. 因原自动机单向无环，闭路径只剩全 `start` 与全 `end`，收缩结果恒为平庸的 $2I$（零相互作用项）；
2. 若强行合并 `start` 与 `end` 为 4 态自动机，虽然出现了合法的两体项，却依然缺失跨越末格点回到首格点的回绕键 $(N-1, 0)$，同时滋生大量四体、六体、八体非法高次项（$N=8$ 时四体项达 270 条），无法靠减常数消除。
3. **正确构造**：保留开边界的 `start -> end` 拓扑，另增 3 条从首格点发射、体内自环 $I$、在末格点闭合的「跨界携带通道」，以 $D_{\mathrm{mpo}} = 5 + 3 = 8$ 精确还原周期环哈密顿量（$N=8$ 命中精确基态 $-3.6510934089$）。
:::

## 数值结果

### MPO 精确度、作用代价与 $J_2$ 扫描

- **逐元素精确度**：$N=4$ 收缩矩阵与直接 ED 之差 $\max\abs{H_{\mathrm{MPO}} - H_{\mathrm{ED}}} = 0.0$，路径计数与 $3(N-1)+3(N-2)$ 逐尺寸精确吻合。
- **逐格点作用**：在 $N=8,\ J_2=0.3$ 随机态上，逐格点收缩 MPO 作用与稠密矩阵乘 `H @ psi` 之差仅 $5.93\times 10^{-17}$，中间张量峰值维度为 $D \cdot 2^N$（相比 $2^N \times 2^N$ 稠密阵省去一个 $2^N$ 因子；若输入为键维 $\chi$ 的 MPS，复杂度则完全降至多项式 $O(N D^2 \chi^2 d^2)$）。

![N=8 开链 J2 扫描能量曲线与 Majumdar-Ghosh 极大点](/media/qcp/06-mpo-mps/j2-scan.webp)
*图 2：$N=8$ 开边界链的 $E_0(J_2)$ 扫描。次近邻排斥 $J_2>0$ 挫败近邻反铁磁关联而推高能量，在 $J_2=0.5$ 处达精确 MG 值 $E_0 = -3N/8 = -3.0$，随后二聚化主导使能量回落。*

### 典型量子态的左正则 MPS 与面积律对照

对 $N=10$ 的五种代表态执行逐切口 SVD 左正则分解（等距残差 $\le 2.2\times 10^{-15}$，波函数重构误差 $\le 5.3\times 10^{-15}$）：

| 量子态 | 键维分布 $\{D_0, \dots, D_{10}\}$ | 中点纠缠熵 $S$（nat） | 纠缠规律 |
| --- | --- | :---: | --- |
| Néel 态 | $[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]$ | $0$ | 乘积态（面积律零点） |
| GHZ 态 | $[1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1]$ | $\ln 2 \approx 0.6931$ | 常数键维面积律 |
| W 态 | $[1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1]$ | $\ln 2 \approx 0.6931$ | 常数键维面积律（中点恰取等 $\ln 2$） |
| 二聚体态 | $[1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1]$ | $\ln 2$（奇切口）/ $0$（偶切口） | 键内与键间交替 |
| Haar 随机态 | $[1, 2, 4, 8, 16, 32, 16, 8, 4, 2, 1]$ | $2.9484$ | 满秩体积律（不可压缩） |

![N=12 体积律随机态与面积律基态的 MPS 截断误差对比](/media/qcp/06-mpo-mps/area-vs-volume-truncation.webp)
*图 3：$N=12$ 上随机态与有能隙基态随键维 $\chi$ 的截断误差对比。随机态直到 $\chi=32$ 误差仍高达 $5.6\times 10^{-2}$，而有能隙基态在 $\chi=16$ 即达 $10^{-8}$ 量级。*

### 自旋-$1$ AKLT 态与母哈密顿量检验

一维自旋-$1$ AKLT 态由键维 $\chi=2$ 的精确 MPS 矩阵（对应泡利矩阵 $\sigma^z, \pm\sqrt{2}\sigma^\pm$）构造，其母哈密顿量由相邻两格点总自旋 $S_{ij}=2$ 的投影算符构成：$H_{\mathrm{AKLT}} = \sum_i \Pi_{i,i+1}^{S=2}$。数值验证得到以下核心性质：

- **精确零能基态**：$N=4,6,8$ 上每条键满足 $\norm{\Pi_{i,i+1}^{S=2}\ket{\psi_{\mathrm{AKLT}}}} \le 2.2\times 10^{-16}$；
- **开链 4 重拓扑边缘简并**：$H_{\mathrm{AKLT}}$ 基态能量 $E_0 = 0$，简并度恒为 $4$，基态子空间内 $S_{\mathrm{tot}}^2$ 本征值为 $\{0, 2, 2, 2\}$，即 $S_{\mathrm{tot}} = 0 \oplus 1$——源自链两端各悬留一个自由虚拟自旋-$1/2$（$\tfrac{1}{2}\otimes\tfrac{1}{2} = 0 \oplus 1$）；
- **键自旋权重澄清**：由于两体自旋点积在 $S_{ij}=0,1,2$ 上分别取 $-2, -1, +1$，结合 $w_2 \equiv 0$ 得 $\ev{\mathbf{S}_i\cdot\mathbf{S}_{i+1}} = -1 - w_0$。AKLT 并非“每条键都是纯单重态”，而是 $S_{ij}=0$ 与 $S_{ij}=1$ 按极限比例 $1/3 : 2/3$ 混合，键能按传递矩阵次大本征值平方 $(1/3)^2 = 1/9$ 指数收敛至 $-4/3$。

![AKLT 中间键自旋权重与键能随链长收敛至 -4/3](/media/qcp/06-mpo-mps/aklt-weights-energy.webp)
*图 4：左图显示 AKLT 链中间键满足 $w_2 \equiv 0$ 且 $(w_0, w_1) \to (1/3, 2/3)$；右图显示中间键能以每增加两格衰减约 9 倍的速度指数逼近精确极限 $-4/3$。*

## 验证与工程要点

- **191 项测试全绿与内存优化**：含零共享独立 ED 交叉验证、4 类 MPO 边表变异测试（`no_j2` / `flip_sign` / `wrong_edge` / `pbc`）以及 AKLT 投影算符幂等性检验；优化收缩路径后峰值内存从 $1.35\text{ GB}$ 降至 $456\text{ MB}$，全套 8 项任务仅耗时 $0.7\text{ s}$。
