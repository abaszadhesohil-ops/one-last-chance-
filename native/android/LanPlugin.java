package com.onelastchance.game;

import android.content.Context;
import android.net.wifi.WifiManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridges LanCore to the web game. */
@CapacitorPlugin(name = "Lan")
public class LanPlugin extends Plugin implements LanCore.Listener {
    private final LanCore core = new LanCore(this);
    private WifiManager.MulticastLock lock;

    @PluginMethod
    public void host(PluginCall call) {
        try { core.host(); call.resolve(new JSObject().put("ip", LanCore.localAddress())); }
        catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void search(PluginCall call) {
        try {
            // Many phones drop broadcast packets unless this lock is held.
            if (lock == null) {
                WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                lock = wifi.createMulticastLock("olc-arena");
            }
            if (!lock.isHeld()) lock.acquire();
            core.search();
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void join(PluginCall call) {
        final String ip = call.getString("ip", "");
        new Thread(() -> {
            try { core.join(ip); unlock(); call.resolve(); }
            catch (Exception e) { call.reject(e.getMessage()); }
        }).start();
    }

    @PluginMethod
    public void send(PluginCall call) { core.send(call.getString("data", "")); call.resolve(); }

    @PluginMethod
    public void close(PluginCall call) { core.close(); unlock(); call.resolve(); }

    private void unlock() { if (lock != null && lock.isHeld()) lock.release(); }

    @Override protected void handleOnDestroy() { core.shutdown(); unlock(); }
    @Override public void open() { notifyListeners("open", new JSObject()); }
    @Override public void message(String line) { notifyListeners("message", new JSObject().put("data", line)); }
    @Override public void closed(String reason) { unlock(); notifyListeners("closed", new JSObject().put("reason", reason)); }
    @Override public void found(String ip) { notifyListeners("found", new JSObject().put("ip", ip)); }
}
