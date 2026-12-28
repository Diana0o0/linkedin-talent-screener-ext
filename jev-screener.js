/**
 * LinkedIn Talent Screener - Content Script (v2.0.0)
 * Powered strictly by TypeSafe Jev (System One) + Eason SOP Rules
 */

(() => {
  function isLinkedInProfile() {
    return window.location.hostname.includes("linkedin.com") && 
           window.location.pathname.startsWith("/in/");
  }

  if (!isLinkedInProfile()) return;

  console.log("[Jev Screener v2] Active on profile:", window.location.href);

  let isEvaluating = false;
  let currentCandidateData = null;
  let hudContainer = null;
  let isExpanded = true;

  // Jev System One Questions: Atomic Dimensions (Company, Role, Location, Tenure, Grade)
  const JEV_QUESTIONS = {
    track: {
      type: "choice",
      instructions: "Classify this candidate into one of the four core target LatAm tracks, or unmatched if outside target geography/domain.",
      criteria: {
        mexico_sales: "B2B Enterprise Sales / BD Manager in Mexico (CDMX). Fintech, Lending, Banking, BPO/CCaaS, collections. Native Spanish.",
        mexico_voice_designer: "Mexican Spanish Conversation Designer / Computational Linguist / UX in Mexico. Voicebot/call scripts, LLM prompts, ASR/TTS. Native es-MX.",
        brazil_presales: "Solutions Engineer / Pre-sales Consultant in Brazil (São Paulo). CCaaS, Contact Center, PBX/SIP, software demos, RFP/PoC. Fluent pt-BR & English.",
        brazil_voice_designer: "Brazilian Portuguese Conversation Designer / UX Writer / CX Designer in Brazil. Voicebot/chatbot flows, UX writing, LLM prompt engineering, TTS QA. Native pt-BR.",
        unmatched: "Outside Mexico/Brazil, junior call center agent, HR, accountant, general dev without voice/sales/presales scope."
      }
    },
    company_match: {
      type: "noul",
      instructions: "Does candidate come from relevant company background (Banks, Fintech, Lending, CCaaS, BPO, Payments, Telecommunications)?",
      boundary: {
        true: "Candidate works/worked at banks, fintechs, lending, payment networks, CCaaS, major BPOs, or enterprise SaaS companies.",
        false: "Candidate comes from unrelated traditional industries (e.g. food delivery, physical retail store, mining, pure apparel) with zero enterprise tech/financial context."
      }
    },
    role_match: {
      type: "noul",
      instructions: "Is candidate in an authentic B2B hunter sales, pre-sales solution architect, or conversational UX design role rather than entry support/clerk?",
      boundary: {
        true: "Candidate is a substantive B2B sales manager, KA director, solution consultant, UX writer, or conversation designer.",
        false: "Candidate is an entry-level inbound phone agent, telemarketer, retail store clerk, recruiter, or back-office admin."
      }
    },
    location_ok: {
      type: "noul",
      instructions: "Does candidate location satisfy work policy? (Mexico sales strictly requires Mexico City / CDMX; Brazil & all pre-sales/voice roles support remote/any city)",
      boundary: {
        true: "Candidate is located in CDMX for Mexico sales, or located anywhere in Brazil/Mexico for remote-eligible roles.",
        false: "Candidate is outside Mexico City for a Mexico sales role, or outside target countries entirely."
      }
    },
    grade: {
      type: "score",
      instructions: "Rate the overall candidate match grade from Tier D to Tier A.",
      criteria: [
        "Tier D: Disqualified / hard redlines / unmatched",
        "Tier C: Marginal / junior / unrelated discipline",
        "Tier B: Qualified pipeline addition / meets baseline",
        "Tier A: Top-tier benchmark / strong track record / competitor background"
      ]
    }
  };

  function extractProfileDOM() {
    const main = document.querySelector("main") || document.body;

    // A. Name
    let name = "";
    const nameH1 = Array.from(main.querySelectorAll("h1, h2")).find(h => {
      const t = h.innerText.trim();
      return t && !t.includes("notifications") && !t.includes("Ad Options") && !t.includes("Explore") && t.length < 50;
    });
    if (nameH1) name = nameH1.innerText.trim();

    const firstSec = main.querySelector("section");
    const topNodes = [];
    if (firstSec) {
      const walker = document.createTreeWalker(firstSec, NodeFilter.SHOW_TEXT, null, false);
      let n;
      while(n = walker.nextNode()) {
        const val = n.nodeValue.trim();
        if (val && val.length > 0 && !val.startsWith("·")) topNodes.push(val);
      }
    }
    if (!name && topNodes.length > 0) name = topNodes[0];

    // B. Headline
    let headline = document.querySelector(".text-body-medium.break-words")?.innerText.trim() || "";
    if (!headline) {
      for (let i = 1; i < Math.min(topNodes.length, 6); i++) {
        if (topNodes[i].length > headline.length && !topNodes[i].includes("Contact info") && !topNodes[i].includes("Message")) {
          headline = topNodes[i];
        }
      }
    }

    // C. Location
    let location = document.querySelector("span.text-body-small.inline.t-black--light")?.innerText.trim() || 
                   document.querySelector(".mt2 span.text-body-small")?.innerText.trim() || "";
    if (!location) {
      for (let i = 1; i < Math.min(topNodes.length, 8); i++) {
        const t = topNodes[i];
        if (t !== headline && (t.includes(",") || t.includes("Metro") || t.includes("City") || t.includes("Mexico") || t.includes("Brazil") || t.includes("Manila") || t.includes("São Paulo"))) {
          location = t;
          break;
        }
      }
    }

    // D. Experiences
    const experiences = [];
    const expSection = document.getElementById("experience")?.closest("section") ||
                       Array.from(main.querySelectorAll("section")).find(s => s.innerText.includes("Experience") || s.innerText.includes("Experiencia"));
    if (expSection) {
      const items = expSection.querySelectorAll("li");
      items.forEach(li => {
        const t = li.innerText.trim();
        if (t && t.length > 10) experiences.push(t.split("\n").slice(0, 4).join(" | "));
      });
    }

    // E. Education & Age (Strictly college experience based)
    const educations = [];
    let detectedGradYear = null;
    const eduSection = document.getElementById("education")?.closest("section") ||
                       Array.from(main.querySelectorAll("section")).find(s => s.innerText.includes("Education") || s.innerText.includes("Educación"));
    if (eduSection) {
      const items = eduSection.querySelectorAll("li");
      items.forEach(li => {
        const t = li.innerText.trim();
        if (t && t.length > 5) {
          educations.push(t.split("\n").slice(0, 3).join(" | "));
          const yearMatch = t.match(/\b(19[7-9]\d|20[0-2]\d)\b/g);
          if (yearMatch && yearMatch.length > 0) {
            const yrNums = yearMatch.map(y => parseInt(y, 10)).filter(y => y >= 1970 && y <= 2026);
            if (yrNums.length > 0) {
              const itemGrad = Math.max(...yrNums);
              if (!detectedGradYear || itemGrad < detectedGradYear) {
                detectedGradYear = itemGrad;
              }
            }
          }
        }
      });
    }

    // Age Policy: (2026 - gradYear) + 22 if university recorded, else neutral
    let estimatedAge = null;
    let ageStatusText = "未记录大学经历 (不限)";
    let isAgePass = true;
    let isAgeUnknown = true;

    if (detectedGradYear) {
      isAgeUnknown = false;
      const currentYear = 2026;
      estimatedAge = (currentYear - detectedGradYear) + 22;
      if (estimatedAge > 50) {
        ageStatusText = `约 ${estimatedAge} 岁 (超 50 岁红线)`;
        isAgePass = false;
      } else if (estimatedAge >= 28 && estimatedAge <= 42) {
        ageStatusText = `约 ${estimatedAge} 岁 (28-42 黄金期)`;
        isAgePass = true;
      } else {
        ageStatusText = `约 ${estimatedAge} 岁 (符合工作年龄)`;
        isAgePass = true;
      }
    }

    // Gap detection: check if latest job ended <= 2025
    let hasRecentGap = false;
    let gapText = "在职连续";
    if (experiences.length > 0) {
      const topExp = experiences[0];
      const hasPresent = /present|actualidad|actualmente|actuality|at[eé]\s+o\s+momento|hoje|至今/i.test(topExp);
      const endsInPast = /\b(aug|sep|oct|nov|dec|jan|feb|mar|apr|may|jun|jul)?\s*202[0-5]\b/i.test(topExp);
      if (endsInPast && !hasPresent) {
        hasRecentGap = true;
        gapText = "存在近 1 年职业空档 (Gap)";
      }
    }

    return {
      name: name || "未知候选人",
      headline,
      location: location || "未知地区",
      experiences,
      educations,
      detectedGradYear,
      estimatedAge,
      ageStatusText,
      isAgePass,
      isAgeUnknown,
      hasRecentGap,
      gapText,
      profileUrl: window.location.href.split("?")[0]
    };
  }


  // Wait specifically for the About / Summary or Experience section to hydrate into DOM
  async function waitForAboutOrContent(maxWaitMs = 3500) {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      const main = document.querySelector('main') || document.body;
      const hasAbout = !!document.getElementById('about') || 
                       Array.from(main.querySelectorAll('section')).some(s => /^About/i.test(s.innerText.trim()));
      const hasExp = !!document.getElementById('experience') || 
                     Array.from(main.querySelectorAll('section')).some(s => /Experience|Experiencia/i.test(s.innerText));

      // If About is loaded, or at least Experience is loaded, proceed!
      if (hasAbout || hasExp) {
        // Brief 150ms buffer for text children to settle
        await new Promise(r => setTimeout(r, 150));
        return { loaded: true, hasAbout, hasExp, waitTimeMs: Date.now() - startTime };
      }
      await new Promise(r => setTimeout(r, 200));
    }
    return { loaded: false, hasAbout: false, hasExp: false, waitTimeMs: maxWaitMs };
  }

  async function runEvaluation() {
    if (isEvaluating) return;
    isEvaluating = true;

    renderHud({ status: "loading" });
    const readyState = await waitForAboutOrContent(3500);
    console.log("[Jev Screener] Content readiness:", readyState);

    const domData = extractProfileDOM();
    currentCandidateData = domData;

    const stateText = `
Name: ${domData.name}
Headline: ${domData.headline}
Location: ${domData.location}
Recent Experiences:
${domData.experiences.slice(0, 4).join("\n")}
Education:
${domData.educations.join("\n")}
Estimated Age: ${domData.estimatedAge || "Unknown"}
    `.trim();

    try {
      const startTime = performance.now();
      const response = await chrome.runtime.sendMessage({
        type: "CALL_JEV",
        payload: {
          state: stateText,
          questions: JEV_QUESTIONS
        }
      });

      const latencyMs = Math.round(performance.now() - startTime);
      if (!response || !response.success) {
        throw new Error(response ? response.error : "No response from background script");
      }

      renderHud({
        status: "ready",
        domData,
        answers: response.data.answers,
        latencyMs
      });
    } catch (err) {
      console.error("[Jev Screener] Failed:", err);
      renderHud({ status: "error", error: err.message });
    } finally {
      isEvaluating = false;
    }
  }

  function renderHud(state) {
    if (!hudContainer) {
      hudContainer = document.createElement("div");
      hudContainer.id = "jev-hud-root";
      document.body.appendChild(hudContainer);
    }

    if (state.status === "loading") {
      hudContainer.innerHTML = `
        <div id="jev-hud-pill">
          <div class="jev-pill-dot loading"></div>
          <span>Jev 正在极速判定...</span>
        </div>
      `;
      return;
    }

    if (state.status === "error") {
      hudContainer.innerHTML = `
        <div id="jev-hud-pill" style="border-color: rgba(239, 68, 68, 0.4)">
          <div class="jev-pill-dot error"></div>
          <span>Jev 异常: ${state.error}</span>
          <button id="jev-retry-btn" style="background:none; border:none; color:#38bdf8; cursor:pointer; margin-left:4px;">重试</button>
        </div>
      `;
      document.getElementById("jev-retry-btn")?.addEventListener("click", runEvaluation);
      return;
    }

    const { domData, answers, latencyMs } = state;
    const trackKey = answers.track?.choice || "unmatched";

    const trackNames = {
      mexico_sales: "墨西哥销售 (BD / KA)",
      mexico_voice_designer: "墨西哥话术 (Conversation / UX)",
      brazil_presales: "巴西售前 (Solutions Engineer)",
      brazil_voice_designer: "巴西话术 (UX / Design)",
      unmatched: "未匹配序列 (Unmatched)"
    };

    // Calculate Grade Badge
    const gradeScore = answers.grade ? answers.grade.score : 0;
    let gradeBadge = "Tier B (建议推进)";
    let gradeColor = "#16a34a";
    let pillClass = "pass";

    if (gradeScore >= 2.5) {
      gradeBadge = "Tier A (强匹配标杆)";
      gradeColor = "#16a34a";
      pillClass = "pass";
    } else if (gradeScore >= 1.5) {
      gradeBadge = "Tier B (符合基准)";
      gradeColor = "#d97706";
      pillClass = "warning";
    } else if (gradeScore >= 0.8) {
      gradeBadge = "Tier C (储备参考)";
      gradeColor = "#d97706";
      pillClass = "warning";
    } else {
      gradeBadge = "Tier D (红线排除)";
      gradeColor = "#dc2626";
      pillClass = "fail";
    }

    // Atomic Checks (Both company & role must match)
    const isCompanyOk = (answers.company_match?.noul || 0) >= 0.5;
    const isRoleOk = (answers.role_match?.noul || 0) >= 0.5;
    const isLocOk = (answers.location_ok?.noul || 0) >= 0.5;

    // Render Pill
    if (!isExpanded) {
      hudContainer.innerHTML = `
        <div id="jev-hud-pill">
          <div class="jev-pill-dot ${pillClass}"></div>
          <span>🎯 Jev: <b>${trackNames[trackKey].split(" ")[0]}</b> · ${gradeBadge.split(" ")[0]} | 展开 ▾</span>
        </div>
      `;
      hudContainer.querySelector("#jev-hud-pill").addEventListener("click", () => {
        isExpanded = true;
        renderHud(state);
      });
      return;
    }

    // Render Ultra-Clean Card
    hudContainer.innerHTML = `
      <div id="jev-hud-card">
        <!-- Header -->
        <div class="jev-header">
          <div class="jev-title-wrap">
            <h3>🎯 Jev 极速初筛 · ${domData.name}</h3>
            <p>匹配：<b style="color:#4f46e5;">${trackNames[trackKey]}</b></p>
          </div>
          <button class="jev-close-btn" id="jev-collapse-btn" title="折叠面板">✕</button>
        </div>

        <!-- Grade Banner -->
        <div class="jev-verdict-box" style="padding: 10px 14px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:12px; font-weight:700; color:#64748b;">综合评级</span>
          <span style="font-size:15px; font-weight:800; color:${gradeColor};">${gradeBadge}</span>
        </div>

        <!-- Atomic Dimension Checks (Clean Status Badges) -->
        <div class="jev-section" style="gap:8px;">
          <div class="jev-check-item">
            <span class="icon">${isCompanyOk ? "✅" : "❌"}</span>
            <span><b>公司背景匹配</b>：${isCompanyOk ? "[ 满足 ] 目标行业与大厂背书" : "[ ❌ 不满足 ] 行业不匹配"}</span>
          </div>

          <div class="jev-check-item">
            <span class="icon">${isRoleOk ? "✅" : "❌"}</span>
            <span><b>岗位职能匹配</b>：${isRoleOk ? "[ 满足 ] 真实业务担当 (非客服座席)" : "[ ❌ 不满足 ] 非目标职能"}</span>
          </div>

          <div class="jev-check-item">
            <span class="icon">${isLocOk ? "✅" : "❌"}</span>
            <span><b>工作地点要求</b>：${isLocOk ? "[ 满足 ] CDMX 办公室 或 居家全境" : "[ ❌ 不满足 ] 常驻地不符合"}</span>
          </div>

          <div class="jev-check-item">
            <span class="icon">${!domData.hasRecentGap ? "✅" : "⚠️"}</span>
            <span><b>履历稳定性</b>：${!domData.hasRecentGap ? "[ 满足 ] 在职状态平稳" : "[ ⚠️ 警示 ] 存在近 1 年职业空档"}</span>
          </div>

          <div class="jev-check-item">
            <span class="icon">${domData.isAgeUnknown ? "➖" : (domData.isAgePass ? "✅" : "❌")}</span>
            <span><b>年龄层级推算</b>：${domData.isAgeUnknown ? "[ ➖ 不限 ] 无大学年份记录" : (domData.isAgePass ? `[ 满足 ] ${domData.ageStatusText}` : `[ ❌ 超龄 ] ${domData.ageStatusText}`)}</span>
          </div>
        </div>

        <!-- Actions -->
        <div class="jev-actions">
          <button class="jev-btn jev-btn-primary" id="jev-copy-btn">📋 复制初筛结果</button>
          <button class="jev-btn jev-btn-secondary" id="jev-options-btn">⚙️ 规则设置</button>
          <button class="jev-btn jev-btn-secondary" id="jev-rerun-btn">🔄 重新检测</button>
        </div>

        <!-- Footer -->
        <div class="jev-footer">
          <span>TypeSafe Jev System One · ${latencyMs}ms</span>
          <span>100% 格式确定性</span>
        </div>
      </div>
    `;

    document.getElementById("jev-collapse-btn")?.addEventListener("click", () => {
      isExpanded = false;
      renderHud(state);
    });

    document.getElementById("jev-rerun-btn")?.addEventListener("click", runEvaluation);

    document.getElementById("jev-options-btn")?.addEventListener("click", () => {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else {
        window.open(chrome.runtime.getURL("options.html"));
      }
    });

    document.getElementById("jev-copy-btn")?.addEventListener("click", () => {
      const copyText = `
### 🎯 Jev 候选人极速初筛卡 · ${domData.name}

- **匹配岗位**：${trackNames[trackKey]}
- **综合评级**：${gradeBadge}
- **公司背景**：${isCompanyOk ? "✅ 满足 (目标行业/大厂背书)" : "❌ 不满足"}
- **岗位职能**：${isRoleOk ? "✅ 满足 (业务担当/非坐席)" : "❌ 不满足"}
- **工作地点**：${isLocOk ? "✅ 满足 (CDMX / 居家)" : "❌ 不满足"}
- **稳定性**：${!domData.hasRecentGap ? "✅ 满足 (在职连续)" : "⚠️ 警示 (存在近1年Gap)"}
- **年龄推算**：${domData.isAgeUnknown ? "➖ 不限 (未记录大学经历)" : (domData.isAgePass ? `✅ 满足 (${domData.ageStatusText})` : `❌ 超龄 (${domData.ageStatusText})`)}
- **领英链接**：${domData.profileUrl}

*(评估引擎: TypeSafe Jev System One · ${latencyMs}ms)*
      `.trim();

      navigator.clipboard.writeText(copyText).then(() => {
        const btn = document.getElementById("jev-copy-btn");
        if (btn) {
          btn.innerText = "✅ 已复制到剪贴板！";
          setTimeout(() => { btn.innerText = "📋 复制初筛结果"; }, 2000);
        }
      });
    });
  }

  if (document.readyState === "complete") {
    setTimeout(runEvaluation, 800);
  } else {
    window.addEventListener("load", () => setTimeout(runEvaluation, 800));
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "URL_CHANGED") {
      setTimeout(runEvaluation, 1000);
    }
  });

})();
