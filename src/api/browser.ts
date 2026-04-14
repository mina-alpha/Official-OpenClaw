/**
 * Browser API Routes - Cloudflare Browser Rendering for web automation
 */

import { Hono } from 'hono';
import type { Env } from '../types';

export const browserRoutes = new Hono<{ Bindings: Env }>();

// Take a screenshot of a webpage
browserRoutes.post('/screenshot', async (c) => {
  const { url, width, height } = await c.req.json();

  if (!url) {
    return c.json({ error: 'URL is required' }, 400);
  }

  try {
    const browser = await puppeteer.launch(c.env.BROWSER);
    const page = await browser.newPage();

    await page.setViewport({
      width: width || 1280,
      height: height || 720,
    });

    await page.goto(url, { waitUntil: 'networkidle0' });
    const screenshot = await page.screenshot({ type: 'png' });
    await browser.close();

    return new Response(screenshot, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    return c.json({
      error: 'Browser screenshot failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Extract text content from a webpage
browserRoutes.post('/extract', async (c) => {
  const { url, selector } = await c.req.json();

  if (!url) {
    return c.json({ error: 'URL is required' }, 400);
  }

  try {
    const browser = await puppeteer.launch(c.env.BROWSER);
    const page = await browser.newPage();

    await page.goto(url, { waitUntil: 'networkidle0' });

    let content: string;
    if (selector) {
      content = await page.$eval(selector, (el: any) => el.textContent) || '';
    } else {
      content = await page.evaluate(() => document.body.innerText);
    }

    const title = await page.title();
    await browser.close();

    return c.json({
      url,
      title,
      content,
      length: content.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return c.json({
      error: 'Browser extraction failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Fill and submit a form
browserRoutes.post('/form', async (c) => {
  const { url, fields, submitSelector } = await c.req.json();

  if (!url || !fields) {
    return c.json({ error: 'URL and fields are required' }, 400);
  }

  try {
    const browser = await puppeteer.launch(c.env.BROWSER);
    const page = await browser.newPage();

    await page.goto(url, { waitUntil: 'networkidle0' });

    // Fill form fields
    for (const [selector, value] of Object.entries(fields)) {
      await page.type(selector, value as string);
    }

    // Submit form if selector provided
    if (submitSelector) {
      await page.click(submitSelector);
      await page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {});
    }

    const resultUrl = page.url();
    const title = await page.title();
    await browser.close();

    return c.json({
      success: true,
      originalUrl: url,
      resultUrl,
      title,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return c.json({
      error: 'Form submission failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
});

// Puppeteer import helper (Cloudflare Browser Rendering)
const puppeteer = {
  async launch(browserBinding: any) {
    return browserBinding;
  },
};
