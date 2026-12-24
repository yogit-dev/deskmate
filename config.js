window.CONFIG = {
  SUPABASE_URL: "https://qhkclrbthlabmvgstmcw.supabase.co",
  SUPABASE_KEY: "sb_publishable_4ongW2HPsKDmr3YcKfP-kA_UNM9D6fg",   // anon/publishable key only, never service_role
  GEMINI_KEY: "stored-in-supabase",  // placeholder, NOT a key. The real key stays in Supabase Secrets
  OWNER_EMAIL: "yogitmeenawat2@gmail.com",  // only this login sees Projects
  MODEL: "gemini-flash-latest"
};

// Sends the app's Gemini requests to your Supabase "ai" function.
(() => {
  const realFetch = window.fetch.bind(window);

  const toContent = (parts = []) => parts.map(p => {
    if (p.text !== undefined) return { type: "text", text: p.text };
    const d = p.inlineData || p.inline_data;
    if (d) return { type: "image_url", image_url: { url: `data:${d.mimeType || d.mime_type};base64,${d.data}` } };
    throw new Error("This request type is not supported by the adapter");
  });

  window.fetch = async (input, init = {}) => {
    const url = String(input.url || input);
    if (!url.startsWith("https://generativelanguage.googleapis.com/") || !/generatecontent/i.test(url)) {
      return realFetch(input, init);
    }

    const body = JSON.parse(init.body || (await input.clone().text()));
    const messages = [];
    const system = body.systemInstruction || body.system_instruction;
    if (system) messages.push({ role: "system", content: system.parts.map(p => p.text).join("\n") });
    for (const c of body.contents) {
      const role = c.role === "model" ? "assistant" : "user";
      const content = role === "assistant" ? c.parts.map(p => p.text || "").join("") : toContent(c.parts);
      messages.push({ role, content });
    }

    // Tell the model this device's date and time
    const now = `Current date and time on the user's device: ${new Date().toString()}`;
    if (system) messages[0].content += "\n" + now;
    else messages.unshift({ role: "system", content: now });

    const request = { messages };
    if (body.tools?.some(t => t.google_search)) request.search = true; // Research mode
    if (body.generationConfig?.responseMimeType === "application/json") request.response_format = { type: "json_object" };

    // Signed-in user's token, as saved by supabase-js
    const ref = new URL(window.CONFIG.SUPABASE_URL).hostname.split(".")[0];
    const session = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) || "null");

    const res = await realFetch(`${window.CONFIG.SUPABASE_URL}/functions/v1/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": window.CONFIG.SUPABASE_KEY,
        "Authorization": `Bearer ${session?.access_token || ""}`
      },
      body: JSON.stringify(request),
      signal: init.signal
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      return new Response(JSON.stringify(data), { status: res.ok ? 502 : res.status, headers: { "Content-Type": "application/json" } });
    }

    const reply = JSON.stringify({
      candidates: [{ content: { role: "model", parts: [{ text: data.choices?.[0]?.message?.content || "" }] }, finishReason: "STOP" }]
    });
    const stream = url.includes("streamGenerateContent");
    return new Response(stream ? `data: ${reply}\n\n` : reply, {
      headers: { "Content-Type": stream ? "text/event-stream" : "application/json" }
    });
  };
})();
