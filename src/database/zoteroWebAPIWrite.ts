/**
 * Zotero 本地 Web API 的写入支持。
 * 读取不需要授权；写入需要本地 API 密钥，由用户在 Zotero 弹窗中选择“始终允许”后获得。
 */
import axios from "axios";
import type SiYuanPluginCitation from "../index";

// 密钥只对本机的 Zotero 有效，因此放在不参与同步的 conf 目录下
const KEY_FILE_PATH = "/conf/siyuan-plugin-citation/zotero-local-api.json";
const APP_NAME = "SiYuan Citation";

// undefined 表示还没有读取过密钥文件
let cachedKey: string | null | undefined;

export type AuthorizeResult = "success" | "once" | "denied" | "unsupported" | "tooManyRequests" | "failed";

export interface ZoteroWriteContent {
  backlink?: { title: string, url: string };
  tags?: string;
}

export async function loadWriteKey(plugin: SiYuanPluginCitation): Promise<string | null> {
  if (cachedKey === undefined) {
    const file = await plugin.kernelApi.getFile(KEY_FILE_PATH, "json") as any;
    cachedKey = file?.key || null;
  }
  return cachedKey as string | null;
}

export async function saveWriteKey(plugin: SiYuanPluginCitation, key: string | null) {
  cachedKey = key;
  await plugin.kernelApi.putFile(KEY_FILE_PATH, false, new Blob([JSON.stringify({ key })], { type: "application/json" }));
}

/**
 * 向 Zotero 申请写入权限。Zotero 会弹窗询问用户，请求在用户作出选择之后才返回。
 */
export async function authorizeWrite(plugin: SiYuanPluginCitation, port: string): Promise<AuthorizeResult> {
  try {
    const apiURL = `http://127.0.0.1:${port}/api/`;
    const headers = { "Content-Type": "application/json", "Zotero-Allowed-Request": "true" };
    // 包括授权在内的 POST 请求都必须带上 Zotero-Server-ID
    const { headers: resHeaders } = await axios({ method: "get", url: apiURL, headers });
    const res = await axios({
      method: "post",
      url: `${apiURL}local/authorize`,
      headers: { ...headers, "Zotero-Server-ID": resHeaders["zotero-server-id"] },
      data: { appName: APP_NAME }
    });
    // 选择“允许”时得到的是一次性密钥，写入一次后就失效，不保存
    if (!res.data.remember) return "once";
    await saveWriteKey(plugin, res.data.key);
    return "success";
  } catch (e: any) {
    switch (e.response?.status) {
      case 403: return e.response.data?.denied ? "denied" : "failed";
      case 404: return "unsupported";
      case 429: return "tooManyRequests";
      default: return "failed";
    }
  }
}

/**
 * 生成需要写入的对象，已经存在的链接和标签不会重复写入。
 */
export function buildWriteObjects(item: any, children: any[], content: ZoteroWriteContent): any[] {
  const objects: any[] = [];
  if (content.tags) {
    const existTags: any[] = item.data.tags ?? [];
    const existNames = new Set(existTags.map(t => t.tag));
    const newNames = [...new Set(content.tags.split(",").map(t => t.trim()))].filter(t => t && !existNames.has(t));
    if (newNames.length) objects.push({
      key: item.key,
      version: item.version,
      tags: [...existTags, ...newNames.map(tag => ({ tag }))]
    });
  }
  if (content.backlink) {
    const { title, url } = content.backlink;
    const existLink = children.find(child => child.data.itemType === "attachment" && child.data.url === url);
    if (!existLink) objects.push({
      itemType: "attachment",
      parentItem: item.key,
      linkMode: "linked_url",
      title,
      url
    });
    else if (existLink.data.title !== title) objects.push({
      key: existLink.key,
      version: existLink.version,
      title
    });
  }
  return objects;
}
