# Ερωτική Φαντασία • AI Chat

Anonymous 18+ AI fantasy & roleplay chat platform built with Next.js, TypeScript, and Tailwind CSS.

## Features

- **Zero tracking**: No database, no cookies, no localStorage. Chat exists only in memory.
- **Server-side API**: API key and system prompt are never exposed to the browser.
- **Bilingual**: Greek (default) and English with language toggle.
- **Age & consent gate**: Mandatory entry screen with clear rules.
- **Dark, sleek UI**: Minimalist design optimized for mobile and desktop.
- **Rate limiting**: 20 requests per minute per IP.
- **Context management**: Limited to last 20 messages for optimal performance.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables in `.env.local`:
   ```bash
   AI_API_KEY=your_featherless_api_key
   ```

3. Run development server:
   ```bash
   npm run dev
   ```

4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_API_BASE_URL` | API endpoint URL | `https://api.featherless.ai/v1` |
| `AI_API_KEY` | Your API key | Required |
| `AI_MODEL_NAME` | Model to use | `zetasepic/Qwen2.5-72B-Instruct-abliterated` |

## Safety Rules

The system prompt enforces strict zero-tolerance rules:
- All characters are adults (18+)
- All interactions are consensual
- No real-world violence, self-harm, trafficking, drugs, or terrorism
- No mention or depiction of minors

## Privacy

- No user accounts or registration
- No chat history stored
- No analytics or tracking
- Session ends when page is refreshed or "Clear" is clicked