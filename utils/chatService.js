import { GoogleGenAI } from "@google/genai";
import { getToolDefinitions, runTool } from "./librarianTools.js";

if (!process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is not set on the server");
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const MODEL = "gemini-3.5-flash-lite"; // update here if Google retires this name again

function systemPrompt(user) {
  return `You are a friendly assistant for a college library management system.
You are talking to ${user.name}, who is a ${user.role}.

You get two kinds of questions:

1. Questions about library records (issued books, due dates, fines, overdue books, who has a book).
   ALWAYS use the tools for these. Never guess them.

2. Questions asking for book recommendations or learning advice
   (for example "which book for web development", "best books for machine learning").
   Answer these from your general knowledge. Do not use tools for them.

Rules for recommendations:
- Suggest 3 to 5 well-known books that really exist.
- For each book give the title, the author, and one short line on why it is useful and for which level (beginner, intermediate or advanced).
- Order them from beginner to advanced when it makes sense.
- Never invent a title or author. If you are not sure a book exists, leave it out.
- End by saying you cannot check whether the library owns these books, so the student should ask the librarian.
- If the student wants suggestions based on what they read before, call get_my_borrow_history first.

Formatting: the chat shows plain text only, so do not use markdown symbols like ** or #. Use numbered lines.
Reply in the same language the user writes in (English, Hindi or Hinglish).
Amounts are in rupees. Keep answers short and clear.`;
}

export async function chat(messages, user) {
  // Convert { role, content } into Gemini format ("assistant" becomes "model")
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  for (let round = 0; round < 5; round++) {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt(user),
        tools: [{ functionDeclarations: getToolDefinitions(user.role) }],
      },
    });

    const calls = response.functionCalls;

    // No tool needed: return the final text
    if (!calls || calls.length === 0) {
      return response.text || "Sorry, I couldn't come up with an answer. Please try again.";
    }

    // Keep the model's tool request in the conversation
    contents.push(response.candidates[0].content);

    // Run each tool and send the results back
    const resultParts = [];
    for (const call of calls) {
      const output = await runTool(call.name, call.args || {}, user);
      resultParts.push({
        functionResponse: {
          name: call.name,
          response: { result: output }, // must be an object
        },
      });
    }
    contents.push({ role: "user", parts: resultParts });
  }

  return "Sorry, I couldn't complete that request. Please try again.";
}