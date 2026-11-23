package fr.pvpmaths.app;

import android.content.Context;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * Découverte du serveur PvpMaths sur le réseau local.
 *
 * - listenBeacons : écoute pendant quelques secondes les annonces UDP diffusées par le serveur
 *   et renvoie l'IP de chaque expéditeur.
 * - getLocalAddresses : liste les adresses IPv4 du téléphone (Wi-Fi, point d'accès…) pour que
 *   la partie JavaScript puisse balayer le sous-réseau si le broadcast est filtré.
 */
@CapacitorPlugin(name = "LanDiscovery")
public class LanDiscoveryPlugin extends Plugin {

    @PluginMethod
    public void getLocalAddresses(PluginCall call) {
        JSArray list = new JSArray();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    if (!(ia.getAddress() instanceof Inet4Address)) continue;
                    JSObject item = new JSObject();
                    item.put("address", ia.getAddress().getHostAddress());
                    item.put("prefix", ia.getNetworkPrefixLength());
                    item.put("name", ni.getName());
                    list.put(item);
                }
            }
        } catch (Exception e) {
            call.reject("Impossible de lire les interfaces réseau", e);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("addresses", list);
        call.resolve(ret);
    }

    @PluginMethod
    public void listenBeacons(PluginCall call) {
        final int timeoutMs = call.getInt("timeoutMs", 3000);
        final int port = call.getInt("port", 5001);

        new Thread(() -> {
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            // sans ce verrou, beaucoup de téléphones jettent les paquets broadcast pour économiser la batterie
            WifiManager.MulticastLock lock = wifi != null ? wifi.createMulticastLock("pvpmaths-discovery") : null;
            JSArray servers = new JSArray();
            Set<String> seen = new HashSet<>();
            DatagramSocket socket = null;
            try {
                if (lock != null) {
                    lock.setReferenceCounted(false);
                    lock.acquire();
                }
                socket = new DatagramSocket(null);
                socket.setReuseAddress(true);
                socket.setBroadcast(true);
                socket.bind(new InetSocketAddress(port));
                socket.setSoTimeout(250);

                byte[] buffer = new byte[1024];
                long deadline = System.currentTimeMillis() + timeoutMs;
                while (System.currentTimeMillis() < deadline) {
                    DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                    try {
                        socket.receive(packet);
                    } catch (SocketTimeoutException ignored) {
                        continue;
                    }
                    String host = packet.getAddress().getHostAddress();
                    if (host == null || seen.contains(host)) continue;
                    try {
                        JSONObject msg = new JSONObject(new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8));
                        if (!"pvpmaths".equals(msg.optString("app"))) continue;
                        JSObject server = new JSObject();
                        server.put("host", host);
                        server.put("port", msg.optInt("port", 5000));
                        server.put("name", msg.optString("name", host));
                        servers.put(server);
                        seen.add(host);
                    } catch (Exception ignored) {
                        // paquet d'une autre application : on l'ignore
                    }
                }
                JSObject ret = new JSObject();
                ret.put("servers", servers);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Écoute du réseau impossible : " + e.getMessage(), e);
            } finally {
                if (socket != null) socket.close();
                if (lock != null && lock.isHeld()) lock.release();
            }
        }, "pvpmaths-discovery").start();
    }
}
