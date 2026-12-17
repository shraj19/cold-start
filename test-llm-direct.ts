/**
 * Test OpenRouter API directly to see the actual error
 */

import "dotenv/config";
import { env } from "./src/env.js";

const baseURL = env.LLM_BASE_URL;
const apiKey = env.LLM_API_KEY;
const model = env.LLM_MODEL;

console.log(`Testing ${model} via ${baseURL}`);

const payload = {
  model,
  messages: [
    {
      role: "user",
      content: "Hello, test request. Please respond with a simple JSON object: {\"status\": \"ok\"}"
    }
  ],
  max_tokens: 100,
};

console.log("\nSending request...");
console.log(`Payload: ${JSON.stringify(payload, null, 2)}`);

try {
  const response = await fetch(`${baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  console.log(`\n✓ HTTP ${response.status}`);
  
  const contentType = response.headers.get("content-type");
  console.log(`Content-Type: ${contentType}`);
  
  const text = await response.text();
  console.log(`\nResponse body:\n${text}`);
  
  if (response.ok) {
    const json = JSON.parse(text);
    console.log(`\n✓ Parsed successfully`);
    console.log(`Result: ${json.choices?.[0]?.message?.content}`);
  } else {
    try {
      const json = JSON.parse(text);
      console.log(`\n✗ Error response (parsed):\n${JSON.stringify(json, null, 2)}`);
    } catch {
      console.log(`\n✗ Error response (raw):\n${text}`);
    }
  }
} catch (err) {
  console.error(`\n✗ Network error:\n${err}`);
}
