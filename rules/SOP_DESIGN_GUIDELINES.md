# 领英极速初筛与岗位规则设计手册 (Jev System One SOP)

本手册供业务主管、HRBP 及后续 AI 自动修正/扩展新岗位规则使用。

---

## 一、 核心架构原则

1. **推断与生成职责严格隔离**：
   - **候选人实时判定**：**100% 仅调用 TypeSafe Jev (System One)**，端到端时延必须保持在 ~350ms 内，拒绝大模型长文本自回归生成，杜绝格式漂移；
   - **新岗位/规则生成**：**仅在此步调用自定义 LLM**，将非结构化 JD、业务口头偏好转化为标准 Jev Choice / Noul / Score Schema。

2. **五大维度原子化拆分标准**：
   - **【公司匹配 (Company Match)】**：必须与【岗位匹配】独立拆分。核验是否出自目标行业（金融、银行、Fintech、消费信贷、CCaaS/云通信、知名BPO）。
   - **【岗位匹配 (Role Match)】**：核验是否为真正的一线业务担当（B2B直销猎手、技术售前架构师、UX对话设计师），坚决一票否决电话客服座席、纯后台人事行政。
   - **【地点与模式 (Location & Mode)】**：
     * 墨西哥销售：**硬性要求常驻墨西哥城（CDMX）且必须在办公室办公（On-site）**；
     * 墨西哥售前、巴西售前、墨西哥话术、巴西话术：**全部无地点要求，支持全境居家办公（Remote）**。
   - **【履历稳定性 (Tenure & Gap)】**：检查最近一份工作是否存在超过 1 年的断档。兼容英/西/葡语常用在职标识（如 `Present`, `Actualidad`, `Até o momento`, `Atualmente`）。
   - **【年龄推算 (Age Policy)】**：**仅有大学经历时才按 `(2026 - 毕业年) + 22` 推算**。若领英没有大学年份记录，**默认不限/不作为扣分项**，严禁误杀。

---

## 二、 梯队评级定性标准 (A / B / C / D)

| 评级 | 定性标准 | 业务建议 |
| :--- | :--- | :--- |
| **Tier A** | 5 项全部满足，且具备行业头部大厂（Visa/Mastercard/BBVA/Take Blip/Nubank/AI Rudder 等）或核心竞对背书 | ⭐️ **核心高优标杆，优先直接建联** |
| **Tier B** | 公司、岗位、地点、语言核心条件全部满足，仅有次要小瑕疵（如近1年小Gap或产品线稍有跨度） | ✅ **符合基准，推荐推进初试** |
| **Tier C** | 跨行业或背景偏弱，缺少关键业务纵深 | ⚠️ **储备候选人，视 HC 紧急度考虑** |
| **Tier D** | 触发任意一项一票否决项（如墨西哥销售不在CDMX、纯客服电话接听员、语言不符） | ❌ **红线拦截，直接排除** |

---

## 三、 Jev Schema 模版规范

后续向规则库增加新岗位时，遵循如下标准 JSON 格式：

```json
{
  "track_id": "mexico_sales",
  "track_name": "墨西哥销售 (BD / KA)",
  "location_rule": {
    "type": "onsite_strict",
    "required_city": "Mexico City / CDMX",
    "allow_remote": false
  },
  "company_match_criteria": "Banks, Fintech, Consumer Lending, Payments, CCaaS, BPO (e.g. BBVA, Mastercard, Clip, Kueski, Pentafon)",
  "role_match_criteria": "Enterprise B2B hunting sales, Key Account Manager, Commercial Director. Exclude call center agents and support.",
  "language_criteria": "Native Mexican Spanish (es-MX) + Professional working English."
}
```
