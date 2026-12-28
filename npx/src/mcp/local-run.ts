import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { homedir } from 'node:os';
import { CHAT_VAR, PROJECTS_VAR, PROJECT_VAR } from '../../../inspect/src/host/ai/editor-mcp';
import { editorRegistry } from '../../../inspect/src/host/local-bridge/editors';
import { localTools } from './local-tools';
import { cloudUrlOf, execGit } from '../../../inspect/src/host/review-link';
import { surfaceModeOf, toolServer } from './server';
import { skillTools } from './skill-tools';

const VERSION = '1';

const cwd = process.env[PROJECT_VAR] ?? process.cwd();

const projects: string[] = JSON.parse(process.env[PROJECTS_VAR] ?? JSON.stringify([cwd]));

const tools = { ...localTools({ registry: editorRegistry(), send: fetch, cwd, git: execGit, cloud: cloudUrlOf(process.env), chat: process.env[CHAT_VAR] }), ...skillTools(homedir(), projects) };

void toolServer(VERSION, tools, undefined, undefined, surfaceModeOf(process.env)).connect(new StdioServerTransport());
