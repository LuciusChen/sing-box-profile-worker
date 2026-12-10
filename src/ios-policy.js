const LOCAL_SUFFIXES = ["local", "lan", "home.arpa"];

function parseSuffixes(value) {
  if (!value) return [];
  if (typeof value !== "string") throw new Error("domain suffixes must be a string");
  const suffixes = [...new Set(value.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean))];
  const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  const validDomain = new RegExp(`^${label}(?:\\.${label})*$`);
  if (suffixes.length > 32 || suffixes.some((item) => item.length > 253 || !validDomain.test(item))) {
    throw new Error("invalid domain suffix list");
  }
  return suffixes;
}

function afterRule(rules, predicate, description) {
  const index = rules.findIndex(predicate);
  if (index < 0) throw new Error(`base config is missing ${description}`);
  return index + 1;
}

export function applyIosPolicy(baseConfig, options = {}) {
  const config = structuredClone(baseConfig);
  const localSuffixes = [...new Set([...LOCAL_SUFFIXES, ...parseSuffixes(options.localDnsSuffixes)])];
  const cnCdnSuffixes = parseSuffixes(options.cnCdnSuffixes);

  const dnsRules = [
    { domain_suffix: localSuffixes, action: "route", server: "system-dns" },
  ];
  if (cnCdnSuffixes.length > 0) {
    dnsRules.push({ domain_suffix: cnCdnSuffixes, action: "route", server: "system-dns" });
  }
  const dnsIndex = afterRule(config.dns.rules, (rule) => rule.preferred_by === "tailscale-dns", "the Tailscale DNS rule");
  config.dns.rules.splice(dnsIndex, 0, ...dnsRules);

  const routeRules = [
    { domain_suffix: localSuffixes, action: "route", outbound: "direct" },
  ];
  if (cnCdnSuffixes.length > 0) {
    routeRules.push({
      type: "logical",
      mode: "and",
      rules: [
        { domain_suffix: cnCdnSuffixes },
        { rule_set: ["geoip-cn"] },
      ],
      action: "route",
      outbound: "direct",
    });
  }
  const routeIndex = afterRule(config.route.rules, (rule) => rule.action === "resolve" && !rule.domain_suffix, "the resolve rule");
  config.route.rules.splice(routeIndex, 0, ...routeRules);
  return config;
}
