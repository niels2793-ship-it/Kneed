// Part of the Kneed project, under the AGPL-3.0 License.
//
// Finds printers on the local network, so the owner need not look up an IP address: every
// address of the computer's own /24 is tried on the Creality control port (9999) and on
// Moonraker's (7125). A Creality printer then says its model through GET /info.

use serde::Serialize;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use crate::creality;

const PROBE_TIMEOUT: Duration = Duration::from_millis(500);
const PARALLEL: usize = 64;
const MOONRAKER_PORT: u16 = 7125;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FoundPrinter {
    pub host: String,
    /// "creality" or "moonraker", as the Printen panel names the connection.
    pub kind: String,
    /// The model for people ("Creality K2 met CFS"); empty when the printer does not say.
    pub name: String,
}

/// The computer's own address on the network it would reach the internet through. Connecting a
/// UDP socket sends nothing; it only picks the route.
fn local_ipv4() -> Option<Ipv4Addr> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:9").ok()?;
    match socket.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() && !ip.is_unspecified() => Some(ip),
        _ => None,
    }
}

/// Every other address of `own`'s /24.
pub fn subnet_hosts(own: Ipv4Addr) -> Vec<Ipv4Addr> {
    let [a, b, c, _] = own.octets();
    (1..=254)
        .map(|d| Ipv4Addr::new(a, b, c, d))
        .filter(|ip| *ip != own)
        .collect()
}

fn answers(ip: Ipv4Addr, port: u16, timeout: Duration) -> bool {
    TcpStream::connect_timeout(&SocketAddr::from((ip, port)), timeout).is_ok()
}

/// The (address, port) pairs that accept a connection, tried `PARALLEL` at a time.
pub fn open_ports(hosts: &[Ipv4Addr], ports: &[u16], timeout: Duration) -> Vec<(Ipv4Addr, u16)> {
    let pairs: Vec<(Ipv4Addr, u16)> = hosts
        .iter()
        .flat_map(|h| ports.iter().map(move |p| (*h, *p)))
        .collect();
    let mut open = Vec::new();
    for chunk in pairs.chunks(PARALLEL) {
        let (sender, receiver) = mpsc::channel();
        for &(ip, port) in chunk {
            let sender = sender.clone();
            thread::spawn(move || {
                let _ = sender.send(answers(ip, port, timeout).then_some((ip, port)));
            });
        }
        drop(sender);
        open.extend(receiver.iter().flatten());
    }
    open.sort();
    open
}

fn creality_name(ip: Ipv4Addr) -> String {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let model = agent
        .get(&format!("http://{ip}/info"))
        .call()
        .ok()
        .and_then(|r| r.into_json::<serde_json::Value>().ok())
        .and_then(|v| v["model"].as_str().map(str::to_string))
        .unwrap_or_default();
    if model.is_empty() {
        String::new()
    } else {
        creality::model_name(&model)
    }
}

/// What answered: a Creality control port wins over a Moonraker port on the same address.
pub fn found_printers(
    open: &[(Ipv4Addr, u16)],
    name_of: impl Fn(Ipv4Addr) -> String,
) -> Vec<FoundPrinter> {
    let mut found: Vec<FoundPrinter> = Vec::new();
    for &(ip, port) in open {
        let host = ip.to_string();
        if found.iter().any(|f| f.host == host) {
            continue;
        }
        let creality =
            port == creality::CONTROL_PORT || open.contains(&(ip, creality::CONTROL_PORT));
        found.push(if creality {
            FoundPrinter {
                host,
                kind: "creality".into(),
                name: name_of(ip),
            }
        } else {
            FoundPrinter {
                host,
                kind: "moonraker".into(),
                name: String::new(),
            }
        });
    }
    found
}

#[tauri::command]
pub async fn printer_discover() -> Result<Vec<FoundPrinter>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let own = local_ipv4().ok_or("Deze computer zit niet op een netwerk")?;
        let open = open_ports(
            &subnet_hosts(own),
            &[creality::CONTROL_PORT, MOONRAKER_PORT],
            PROBE_TIMEOUT,
        );
        Ok(found_printers(&open, creality_name))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn lists_the_rest_of_the_subnet() {
        let hosts = subnet_hosts(Ipv4Addr::new(192, 168, 1, 20));
        assert_eq!(hosts.len(), 253);
        assert_eq!(hosts[0], Ipv4Addr::new(192, 168, 1, 1));
        assert!(!hosts.contains(&Ipv4Addr::new(192, 168, 1, 20)));
    }

    #[test]
    fn finds_an_open_port() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let open = open_ports(&[Ipv4Addr::LOCALHOST], &[port], Duration::from_millis(500));
        assert_eq!(open, vec![(Ipv4Addr::LOCALHOST, port)]);
    }

    #[test]
    fn names_what_answered() {
        let k2 = Ipv4Addr::new(10, 0, 0, 5);
        let klipper = Ipv4Addr::new(10, 0, 0, 9);
        let open = [
            (k2, MOONRAKER_PORT),
            (k2, creality::CONTROL_PORT),
            (klipper, MOONRAKER_PORT),
        ];
        let found = found_printers(&open, |_| "Creality K2 met CFS".into());
        assert_eq!(
            found,
            vec![
                FoundPrinter {
                    host: "10.0.0.5".into(),
                    kind: "creality".into(),
                    name: "Creality K2 met CFS".into()
                },
                FoundPrinter {
                    host: "10.0.0.9".into(),
                    kind: "moonraker".into(),
                    name: String::new()
                },
            ]
        );
    }
}
