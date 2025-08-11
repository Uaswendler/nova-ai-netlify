// netlify/functions/chat.js
// Streams OpenAI Chat Completions to the browser via Server-Sent Events (SSE).
// Keep your OPENAI_API_KEY secret in Netlify > Site settings > Environment variables.
export default async (request, context) => {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const { message } = await request.json().catch(() => ({}));
  if (!message) {
    return new Response("Missing 'message' in body", { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response("OPENAI_API_KEY not configured", { status: 500 });
  }

  // Call OpenAI with streaming on
  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",       // change if you have access to another model
      temperature: 0.7,
      stream: true,
      messages: [
        { role: "system", content: "You are Nova AI, a friendly, helpful assistant. Be concise and practical." },
        { role: "user", content: message }
      ]
    })
  });

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "Upstream error");
    return new Response(`OpenAI error: ${text}`, { status: 502 });
  }

  // Pass OpenAI's SSE stream straight through
  const readable = new ReadableStream({
    async start(controller) {
      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        controller.enqueue(value);
      }
      controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
      controller.close();
    }
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*"
    }
  });
};
