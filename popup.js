document.addEventListener("DOMContentLoaded", async () => {
  const input = document.getElementById("api-key-input");
  const btn = document.getElementById("save-key-btn");

  const res = await chrome.runtime.sendMessage({ type: "GET_API_KEY" });
  if (res && res.apiKey) {
    input.value = res.apiKey;
  }

  btn.addEventListener("click", async () => {
    const newKey = input.value.trim();
    if (!newKey) return;
    await chrome.runtime.sendMessage({ type: "SET_API_KEY", apiKey: newKey });
    btn.innerText = "✅ 已保存";
    setTimeout(() => { btn.innerText = "更新配置"; }, 1500);
  });
});
