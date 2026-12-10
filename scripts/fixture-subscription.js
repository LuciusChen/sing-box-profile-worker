export function node(tag, port) {
  return {
    type: "trojan",
    tag,
    server: "node.example",
    server_port: port,
    password: "example-only",
    tls: { enabled: true, server_name: "node.example" },
  };
}

export const subscription = {
  outbounds: [
    node("Expired example", 1),
    node("HK sample A", 101),
    node("HK sample B", 105),
    node("HK sample C", 110),
    node("SG sample A", 201),
    node("SG sample B", 204),
    node("TW sample", 301),
    node("JP sample A", 401),
    node("JP sample B", 404),
    node("US sample A", 501),
    node("US sample B", 504),
    node("UK sample", 601),
    node("KR sample", 701),
  ],
};
