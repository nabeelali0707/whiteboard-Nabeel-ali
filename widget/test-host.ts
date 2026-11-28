// Dev-only stand-in for ChatGPT / Claude: connects to our /mcp server like a real MCP Apps host,
// calls draw_lesson (?topic=engine|rag|parabola|photosynthesis|binary), loads the widget resource into a sandboxed iframe and drives it with AppBridge.
// Open http://127.0.0.1:3100/mcp/test-host while the dev server runs.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import { FIXTURES } from './fixtures.ts';

const log = (msg: string) => {
  const el = document.getElementById('log')!;
  el.textContent += `${new Date().toLocaleTimeString()}  ${msg}\n`;
};

async function main() {
  const client = new Client({ name: 'test-host', version: '0.1.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', location.origin)));
  log('connected to /mcp');

  const { tools } = await client.listTools();
  const tool = tools.find((t) => t.name === 'draw_lesson');
  const uri = (tool?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri;
  log(`tool draw_lesson → widget ${uri}`);
  if (!tool || !uri) throw new Error('draw_lesson has no widget');

  const wanted = new URLSearchParams(location.search).get('topic') as keyof typeof FIXTURES;
  const args = FIXTURES[wanted] || FIXTURES.photosynthesis;
  const result = await client.callTool({ name: 'draw_lesson', arguments: args });
  log(`tool result: ${(result.content as Array<{ text?: string }>)[0]?.text?.split('\n')[0]}`);

  for (const c of result.content as Array<{ text?: string }>) {
    const note = c.text?.split('left out')[1];
    if (note) log(`left out${note}`);
  }

  const res = await client.readResource({ uri });
  const html = (res.contents[0] as { text: string }).text;
  log(`widget html: ${html.length} chars`);

  const iframe = document.getElementById('view') as HTMLIFrameElement;

  const bridge = new AppBridge(client, { name: 'test-host', version: '0.1.0' }, { serverTools: {}, logging: {}, message: { text: {} } }, { hostContext: { displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'] } });
  bridge.onsizechange = ({ height }) => {
    if (height) iframe.style.height = `${height}px`;
  };
  bridge.onmessage = async ({ content }) => {
    log(`widget → chat message: ${JSON.stringify(content)}`);
    return {};
  };
  bridge.oninitialized = async () => {
    log('widget initialized');
    await bridge.sendToolInput({ arguments: args });
    await bridge.sendToolResult(result as Parameters<typeof bridge.sendToolResult>[0]);
    log('sent tool input + result');
  };
  // listen before the page loads: the widget sends its initialize request as soon as its script runs
  await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
  iframe.srcdoc = html;
}

main().catch((err) => log(`ERROR ${err instanceof Error ? err.message : String(err)}`));
