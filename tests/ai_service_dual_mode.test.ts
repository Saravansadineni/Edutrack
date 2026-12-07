import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { askEduTrackAI, getStoredGeminiApiKey, setStoredGeminiApiKey } from '../src/services/aiService.ts';
import { app } from '../server.js';
import http from 'node:http';

describe('Resilient AI Service Dual-Mode & Express Server Tests', () => {
  it('1. GET /api/health returns status ok and server info', async () => {
    // Start temporary server
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as any).port;

    try {
      const res = await fetch(`http://localhost:${port}/api/health`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, 'ok');
      assert.equal(data.server, 'EduTrack API');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('2. POST /api/ai/chat validates required prompt', async () => {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as any).port;

    try {
      const res = await fetch(`http://localhost:${port}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: '' }),
      });
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.error, /Prompt is required/i);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('3. askEduTrackAI returns requiresKey when backend offline and no client key set', async () => {
    // Clear any test keys in localStorage
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('edutrack_gemini_api_key');
      localStorage.removeItem('klas_settings');
    }

    const result = await askEduTrackAI({
      prompt: 'Summarise CHY1009 Module 1',
      apiKey: '',
      // point to unused port to simulate offline backend
      timeoutMs: 1000,
    });

    assert.equal(result.success, false);
    assert.equal(result.requiresKey, true);
    assert.match(result.error || '', /Google Gemini API Key required/i);
  });

  it('4. Stored API key getter and setter sync accurately', () => {
    setStoredGeminiApiKey('AIzaSyDemoTestKey_12345');
    assert.equal(getStoredGeminiApiKey(), 'AIzaSyDemoTestKey_12345');
    // Clean up
    setStoredGeminiApiKey('');
  });
});
