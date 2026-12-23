package com.onelastchance.game;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** One-to-one line-based TCP link with UDP room discovery. Plain Java, so it is testable off-device. */
public class LanCore {
    public interface Listener { void open(); void message(String line); void closed(String reason); void found(String ip); }

    public static final int PORT = 47777, DISCOVERY_PORT = 47778;
    private static final String HELLO = "OLC-ARENA-1";
    private static final int MAX_LINE = 64 * 1024;

    private final Listener listener;
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private volatile int generation = 0;
    private ServerSocket server;
    private Socket socket;
    private DatagramSocket udp;
    private OutputStream out;

    public LanCore(Listener listener) { this.listener = listener; }

    public synchronized void host() throws IOException {
        close();
        final int gen = generation;
        final ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        s.bind(new InetSocketAddress(PORT));
        server = s;
        thread(() -> {
            try {
                Socket peer = s.accept();
                // Only one guest: stop listening and announcing once someone joins.
                s.close();
                synchronized (this) {
                    if (gen != generation) { peer.close(); return; }
                    if (udp != null) udp.close();
                }
                attach(peer, gen);
            } catch (IOException e) { fail(gen, "Room closed"); }
        });
        try { announce(gen); } catch (IOException ignored) { /* joining by address still works */ }
    }

    private void announce(int gen) throws IOException {
        final DatagramSocket d = new DatagramSocket();
        d.setBroadcast(true);
        udp = d;
        thread(() -> {
            byte[] data = HELLO.getBytes(StandardCharsets.UTF_8);
            while (gen == generation && !d.isClosed()) {
                try {
                    for (InetAddress a : broadcasts()) d.send(new DatagramPacket(data, data.length, a, DISCOVERY_PORT));
                    Thread.sleep(800);
                } catch (Exception e) { break; }
            }
        });
    }

    public synchronized void search() throws IOException {
        close();
        final int gen = generation;
        final DatagramSocket d = new DatagramSocket(null);
        d.setReuseAddress(true);
        d.bind(new InetSocketAddress(DISCOVERY_PORT));
        udp = d;
        thread(() -> {
            byte[] buf = new byte[64];
            while (gen == generation && !d.isClosed()) {
                try {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    d.receive(p);
                    if (HELLO.equals(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8)))
                        listener.found(p.getAddress().getHostAddress());
                } catch (IOException e) { break; }
            }
        });
    }

    /** Blocking; call off the UI thread. */
    public void join(String ip) throws IOException {
        final int gen;
        synchronized (this) { close(); gen = generation; }
        Socket s = new Socket();
        s.connect(new InetSocketAddress(ip, PORT), 4000);
        attach(s, gen);
    }

    private void attach(Socket s, int gen) throws IOException {
        synchronized (this) {
            if (gen != generation) { s.close(); return; }
            s.setTcpNoDelay(true);
            s.setSoTimeout(8000);
            socket = s;
            out = s.getOutputStream();
        }
        listener.open();
        final InputStream in = new BufferedInputStream(s.getInputStream());
        thread(() -> {
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            try {
                int b;
                while ((b = in.read()) >= 0) {
                    if (b == '\n') { if (gen == generation) listener.message(line.toString("UTF-8")); line.reset(); }
                    else if (line.size() < MAX_LINE) line.write(b);
                    else break;
                }
            } catch (IOException ignored) { /* reported below */ }
            fail(gen, "The other player disconnected");
        });
    }

    public void send(final String data) {
        final int gen = generation;
        writer.execute(() -> {
            OutputStream o;
            synchronized (this) { o = gen == generation ? out : null; }
            if (o == null) return;
            try { o.write((data + "\n").getBytes(StandardCharsets.UTF_8)); o.flush(); }
            catch (IOException e) { fail(gen, "Connection lost"); }
        });
    }

    public synchronized void close() {
        generation++;
        try { if (server != null) server.close(); } catch (IOException ignored) { }
        try { if (socket != null) socket.close(); } catch (IOException ignored) { }
        if (udp != null) udp.close();
        server = null; socket = null; udp = null; out = null;
    }

    /** Call once, when the app is destroyed. */
    public void shutdown() { close(); writer.shutdown(); }

    private void fail(int gen, String reason) {
        synchronized (this) { if (gen != generation) return; close(); }
        listener.closed(reason);
    }

    /** This device's Wi-Fi or hotspot address, or an empty string. */
    public static String localAddress() {
        String fallback = "";
        try {
            for (NetworkInterface n : java.util.Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : java.util.Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String name = n.getName();
                    if (name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan")) return a.getHostAddress();
                    fallback = a.getHostAddress();
                }
            }
        } catch (SocketException ignored) { }
        return fallback;
    }

    private static java.util.List<InetAddress> broadcasts() throws IOException {
        java.util.List<InetAddress> list = new java.util.ArrayList<>();
        for (NetworkInterface n : java.util.Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || n.isLoopback()) continue;
            for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) list.add(a.getBroadcast());
        }
        list.add(InetAddress.getByName("255.255.255.255"));
        return list;
    }

    private static void thread(Runnable r) { Thread t = new Thread(r, "olc-lan"); t.setDaemon(true); t.start(); }
}
