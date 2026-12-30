import dns from "node:dns/promises";
import http from "node:http";
import net from "node:net";

/** 공인 인터넷 주소만 통과시킵니다. 방문자가 넣은 주소로 내부망을 들여다볼 수 없게 합니다. */
export function isPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b, c] = ip.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19))
      || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  if (!net.isIPv6(ip)) return false;
  const v = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (mapped) return isPublicIp(mapped[1]);
  return /^[23]/.test(v) && !v.startsWith("2001:db8") && !v.startsWith("2002:") && !/^2001:0?:/.test(v);
}

export async function resolvePublic(host: string): Promise<string> {
  const bare = host.replace(/^\[|\]$/g, "");
  const list = net.isIP(bare) ? [{ address: bare }] : await dns.lookup(bare, { all: true });
  if (!list.length || !list.every((r) => isPublicIp(r.address))) throw new Error("공개된 주소가 아닙니다");
  return (list.find((r) => "family" in r && r.family === 4) ?? list[0]).address;
}

export function parseTarget(input: string): URL {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d+(\/|$)/.test(text) ? text : `https://${text}`);
  } catch {
    throw new Error("주소 형식이 올바르지 않습니다");
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error("http와 https 주소만 진단할 수 있습니다");
  if (url.username || url.password) throw new Error("아이디나 비밀번호가 든 주소는 받지 않습니다");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("기본 포트를 쓰는 주소만 진단할 수 있습니다");
  if (!url.hostname.includes(".") && !url.hostname.startsWith("[")) throw new Error("공개된 주소가 아닙니다");
  return url;
}

/**
 * 브라우저의 모든 연결이 지나는 프록시. 이름을 한 번만 풀어 확인한 바로 그 IP로 연결하므로
 * 리다이렉트나 DNS 재지정으로도 내부 주소에 닿을 수 없습니다.
 */
export async function startGuardProxy(): Promise<{ url: string; close: () => void }> {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url!);
      if (url.protocol !== "http:" || (url.port && url.port !== "80")) throw new Error("blocked");
      const host = await resolvePublic(url.hostname);
      const up = http.request({ host, port: 80, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: url.host } }, (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      });
      up.on("error", () => res.destroy());
      req.pipe(up);
    } catch {
      res.writeHead(403).end();
    }
  });
  server.on("connect", async (req, client, head) => {
    client.on("error", () => {});
    try {
      const at = req.url!.lastIndexOf(":");
      if (req.url!.slice(at + 1) !== "443") throw new Error("blocked");
      const up = net.connect(443, await resolvePublic(req.url!.slice(0, at)), () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        up.write(head);
        up.pipe(client);
        client.pipe(up);
      });
      up.on("error", () => client.destroy());
      client.on("close", () => up.destroy());
    } catch {
      client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`, close: () => { server.close(); server.closeAllConnections(); } };
}
