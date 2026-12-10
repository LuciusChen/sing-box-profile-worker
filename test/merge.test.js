import assert from "node:assert/strict";
import test from "node:test";
import baseConfig from "../src/base-config.json" with { type: "json" };
import linuxBaseConfig from "../src/base-config-linux.json" with { type: "json" };
import { mergeLinuxSubscription, mergeSubscription } from "../src/merge.js";
import { node, subscription } from "../scripts/fixture-subscription.js";

test("merges nodes while preserving custom configuration", () => {
  const merged = mergeSubscription(baseConfig, subscription);
  const byTag = new Map(merged.outbounds.map((item) => [item.tag, item]));
  const dnsServerByTag = new Map(merged.dns.servers.map((item) => [item.tag, item]));
  const ruleSetByTag = new Map(merged.route.rule_set.map((item) => [item.tag, item]));

  assert.equal(merged.route.final, "direct");
  assert.equal(merged.endpoints[0].type, "tailscale");
  assert.equal(merged.inbounds[0].udp_mapping, "address_and_port_dependent");
  assert.equal(byTag.has("Expired example"), false);
  assert.equal(byTag.get("Proxy").default, "Auto");
  assert.equal(byTag.get("Auto").outbounds.length, 10);
  assert.equal(merged.route.default_domain_resolver, "alidns-1");
  assert.equal(dnsServerByTag.get("alidns-1").type, "https");
  assert.equal(dnsServerByTag.get("alidns-2").type, "https");
  assert.equal(ruleSetByTag.get("geoip-google").type, "remote");
  assert.equal(
    merged.route.rules.some(
      (item) => item.outbound === "Proxy" && item.rule_set?.includes("geoip-google"),
    ),
    true,
  );
  assert.deepEqual(byTag.get("United Kingdom").outbounds, ["UK sample"]);
  assert.deepEqual(byTag.get("Korea").outbounds, ["KR sample"]);
  assert.equal(
    merged.outbounds.filter((item) => item.type === "trojan").length,
    subscription.outbounds.length - 1,
  );
});

test("rejects duplicate node tags", () => {
  assert.throws(
    () => mergeSubscription(baseConfig, { outbounds: [node("duplicate", 1), node("duplicate", 2)] }),
    /duplicate node tag/,
  );
});

test("iOS Auto samples several regions before filling remaining slots", () => {
  const tags = [...Array.from({ length: 14 }, (_, i) => `HK sample ${i}`), "TW sample", "JP sample"];
  const config = mergeSubscription(baseConfig, { outbounds: tags.map((tag, i) => node(tag, i + 1)) });
  const candidates = config.outbounds.find((group) => group.tag === "Auto").outbounds;
  assert.equal(candidates.length, 10);
  assert.deepEqual(candidates.slice(0, 3), ["HK sample 0", "TW sample", "JP sample"]);
  assert.equal(new Set(candidates).size, 10);
});

test("neutral names remain usable without matching single-character region hints", () => {
  const names = ["每日更新", "平台节点", "美容专线"];
  const config = mergeSubscription(baseConfig, { outbounds: names.map((tag, i) => node(tag, i + 1)) });
  const members = (tag) => config.outbounds.find((group) => group.tag === tag).outbounds;
  for (const region of ["Japan", "Taiwan", "United States"]) assert.deepEqual(members(region), ["Auto"]);
  assert.deepEqual(members("Auto"), names);
});

test("builds a Linux profile from the existing Arch template", () => {
  const merged = mergeLinuxSubscription(linuxBaseConfig, subscription);
  const byTag = new Map(merged.outbounds.map((item) => [item.tag, item]));

  assert.equal(merged.route.final, "Proxy");
  assert.equal(merged.route.auto_detect_interface, true);
  assert.deepEqual(merged.inbounds.map((item) => item.type), ["tun", "mixed"]);
  assert.deepEqual(merged.http_clients, [{
    tag: "rule-set-via-proxy",
    detour: "Proxy",
  }]);
  assert.equal(merged.route.default_http_client, "rule-set-via-proxy");
  assert.equal(merged.route.rule_set.every((item) => item.type === "remote"), true);
  assert.equal(merged.route.rule_set.every((item) => !Object.hasOwn(item, "download_detour")), true);
  assert.equal(merged.experimental.cache_file.store_dns, true);
  assert.equal(Object.hasOwn(merged.experimental.cache_file, "store_rdrc"), false);
  assert.equal(merged.experimental.clash_api.external_ui_download_detour, "Proxy");
  assert.equal(byTag.get("Auto").outbounds.length, subscription.outbounds.length - 1);
  assert.deepEqual(byTag.get("Auto-JP").outbounds, ["JP sample A", "JP sample B"]);
  assert.deepEqual(byTag.get("Auto-SG").outbounds, ["SG sample A", "SG sample B"]);
  assert.equal(byTag.get("Proxy").outbounds.at(0), "Auto");
  assert.equal(byTag.get("Proxy").outbounds.at(-1), "DIRECT");
});

test("Linux profile resolves proxy node hostnames through direct DNS", () => {
  const hosted = { ...node("hosted", 1), server: "node.example.net" };
  const merged = mergeLinuxSubscription(linuxBaseConfig, { outbounds: [hosted, node("ip", 2)] });
  const first = merged.dns.rules[1];

  assert.deepEqual(first.domain, ["node.example.net", "node.example"]);
  assert.equal(first.server, "dns_direct");
});
