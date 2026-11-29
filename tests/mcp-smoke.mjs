import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { blankCard, createCard, createProject } from '../dist-main/shared/model.js';

const require = createRequire(import.meta.url);
const root = await mkdtemp(join(tmpdir(), 'mtg-mcp-smoke-'));
const profile = join(root, 'profile');
const executable = process.env.MTG_SMOKE_EXECUTABLE;
const windows = process.platform === 'win32';
const electronLog = join(root, 'electron.log');
const transport = new StdioClientTransport({
  command: executable ? resolve(executable) : require('electron'),
  args: [
    ...(executable ? [] : ['.']), '--mcp', `--user-data-dir=${profile}`,
    ...(windows ? ['--enable-logging=file', `--log-file=${electronLog}`] : [])
  ],
  env: windows ? { ELECTRON_NO_ATTACH_CONSOLE: '1' } : undefined,
  stderr: 'pipe'
});
transport.stderr?.pipe(process.stderr, { end: false });
const client = new Client({ name: 'mtg-mcp-smoke', version: '1.0.0' });
const protocolErrors = [];
client.onerror = error => protocolErrors.push(error);
const call = (name, args = {}) => client.callTool({ name, arguments: args }, { timeout: 20_000 });
async function ok(name, args) {
  const response = await call(name, args);
  assert.ok(!response.isError, JSON.stringify(response.content));
  return response.structuredContent;
}

try {
  const connection = client.connect(transport, { timeout: 20_000 });
  if (windows) {
    transport._process?.once('exit', (code, signal) => console.error('Electron MCP exit:', code, signal));
  }
  await connection;
  console.log('Connected to the MCP server.');
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'add_card', 'add_cards', 'add_custom_card', 'apply_artwork_folder', 'change_printing', 'copy_card_style', 'create_project', 'delete_frame_set',
    'delete_preset', 'delete_project', 'describe_model', 'duplicate_project', 'export_cards', 'export_pdf', 'get_asset', 'get_card', 'get_printing',
    'get_project', 'get_schema', 'import_decklist', 'import_image', 'import_image_data', 'list_assets', 'list_cards', 'list_fonts', 'list_printings',
    'list_projects', 'list_symbols', 'move_card', 'parse_decklist', 'remove_cards', 'render_card', 'replace_project', 'reset_card', 'save_frame_set',
    'save_preset', 'save_project_copy', 'search_cards', 'update_cards', 'update_project'
  ]);
  assert.deepEqual(await ok('list_projects'), { projects: [] });
  const parsed = await ok('parse_decklist', { decklist: '2 Lightning Bolt (2X2) 117\n0 Mountain' });
  assert.deepEqual(parsed.entries, [{ name: 'Lightning Bolt', count: 2, set: '2x2', number: '117' }]);
  assert.equal(parsed.errors.length, 1);
  const rejected = await ok('import_decklist', { name: 'Invalid', decklist: '0 Mountain' });
  assert.ok(rejected.errors.length);

  const artwork = join(root, 'art.png');
  await writeFile(artwork, Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOQt3B+vzOdITKvQEpWFgAg0gQ1noIrUAAAAABJRU5ErkJggg==', 'base64'
  ));
  const { asset } = await ok('import_image', { path: artwork });
  const master = {
    ...createCard({ ...blankCard, name: 'MCP Test', mana: '{R}', power: '2', toughness: '3' }, 2),
    art: asset.id,
    statsOverrides: { boxAsset: asset.id, dividerAsset: asset.id, transparentColor: '#ffffff', paddingTop: 2, paddingLeft: 4 },
    frame: { kind: 'template', template: 'full-art' }
  };
  const child = {
    ...createCard({ ...blankCard, name: 'MCP Mirror' }),
    art: asset.id,
    frame: { kind: 'printing' },
    frameMirror: { cardId: master.id, back: false }
  };
  const project = { ...createProject(), name: 'MCP smoke', cards: [master, child] };
  const { projectId } = await ok('save_project_copy', { project });
  assert.notEqual(projectId, project.id);
  assert.deepEqual(await ok('list_projects'), { projects: [{ id: projectId, name: project.name }] });
  assert.deepEqual((await ok('get_project', { projectId })).project, { ...project, id: projectId });
  assert.equal(JSON.parse(await readFile(join(profile, 'projects', `${projectId}.json`), 'utf8')).name, project.name);

  const model = await ok('describe_model');
  assert.ok(model.editing.cardKeys.front.includes('frame'));
  assert.ok((await ok('get_schema', { target: 'card' })).schema);
  assert.ok((await ok('list_symbols')).symbols.includes('T'));
  assert.ok(Array.isArray((await ok('list_fonts')).fonts));

  const empty = await ok('create_project', { name: 'Edited' });
  const edited = empty.projectId;
  const added = await ok('add_custom_card', { projectId: edited, fields: { name: 'Made by MCP', power: '1' }, count: 2, art: asset.id });
  const [created] = (await ok('list_cards', { projectId: edited })).cards;
  assert.equal(created.name, 'Made by MCP');
  await ok('update_cards', { projectId: edited, cardIds: [created.id], patch: { fields: { rules: 'Flying' }, frame: { kind: 'template', template: 'full-art' } } });
  assert.equal((await ok('get_card', { projectId: edited, cardId: created.id })).card.fields.rules, 'Flying');
  assert.ok((await call('update_cards', { projectId: edited, cardIds: [created.id], patch: { art: 'f'.repeat(64) } })).isError);
  assert.ok((await call('update_cards', { projectId: edited, cardIds: [created.id], patch: { count: 0 } })).isError);
  await ok('update_project', { projectId: edited, patch: { name: 'Renamed', frame: { kind: 'template', template: 'extended-art' } } });
  const { presetId } = await ok('save_preset', { projectId: edited, preset: { name: 'Preset', asset: asset.id, zones: model.editing.zones.default, textColor: '#000000' } });
  await ok('delete_preset', { projectId: edited, presetId });
  assert.equal(added.cardRows, 1);
  const shot = await call('render_card', { projectId: edited, cardId: created.id, dpi: 72 });
  assert.ok(!shot.isError, JSON.stringify(shot.content));
  const image = shot.content.find(part => part.type === 'image');
  assert.equal(image.mimeType, 'image/png');
  assert.deepEqual(Array.from(Buffer.from(image.data, 'base64').subarray(1, 4)), [80, 78, 71]);
  const seen = await call('get_asset', { assetId: asset.id });
  assert.equal(seen.content[0].type, 'image');
  await ok('move_card', { projectId: edited, cardId: created.id, toIndex: 0 });
  const copy = await ok('duplicate_project', { projectId: edited });
  await ok('remove_cards', { projectId: copy.projectId, cardIds: [created.id] });
  assert.equal((await ok('list_cards', { projectId: copy.projectId })).total, 0);
  await ok('delete_project', { projectId: copy.projectId });
  assert.ok((await call('get_project', { projectId: copy.projectId })).isError);
  const subset = join(root, 'subset.zip');
  await ok('export_cards', { projectId: edited, path: subset, cardIds: [created.id] });
  assert.deepEqual(Object.keys(unzipSync(await readFile(subset))), ['fronte/0001-Made by MCP.png']);
  await ok('delete_project', { projectId: edited });

  const pdf = join(root, 'cards.pdf');
  const zip = join(root, 'cards.zip');
  await ok('export_pdf', { projectId, path: pdf, paper: 'Letter' });
  await ok('export_cards', { projectId, path: zip, format: 'jpg', bleed: 'mpc', copies: true });
  const original = await readFile(pdf);
  const doc = await PDFDocument.load(original);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 612) < 0.001 && Math.abs(height - 792) < 0.001);
  const entries = unzipSync(await readFile(zip));
  assert.deepEqual(Object.keys(entries), ['fronte/0001-MCP Test.jpg', 'fronte/0002-MCP Test.jpg', 'fronte/0003-MCP Mirror.jpg']);
  assert.deepEqual(Array.from(entries['fronte/0001-MCP Test.jpg'].subarray(0, 2)), [255, 216]);
  assert.ok((await call('export_pdf', { projectId, path: pdf })).isError);
  assert.ok((await call('export_pdf', { projectId, path: 'relative.pdf' })).isError);
  assert.deepEqual(await readFile(pdf), original);
  assert.deepEqual(protocolErrors, []);
  console.log('MCP smoke passed.');
} catch (error) {
  if (windows) {
    const log = await readFile(electronLog, 'utf8').catch(() => '');
    if (log) console.error(log);
    for (const protocolError of protocolErrors) console.error(protocolError);
  }
  throw error;
} finally {
  await client.close();
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
}
