import com.onelastchance.game.LanCore;
import java.util.concurrent.*;

/** Real sockets on this machine: host, join, exchange messages, disconnect. */
public class LanTest {
    static class Log implements LanCore.Listener {
        final BlockingQueue<String> q = new LinkedBlockingQueue<>();
        public void open() { q.add("open"); }
        public void message(String m) { q.add("msg:" + m); }
        public void closed(String r) { q.add("closed"); }
        public void found(String ip) { }
        void expect(String want) throws Exception {
            String got = q.poll(5, TimeUnit.SECONDS);
            if (!want.equals(got)) throw new AssertionError("expected " + want + ", got " + got);
        }
    }
    public static void main(String[] args) throws Exception {
        Log a = new Log(), b = new Log();
        LanCore host = new LanCore(a), guest = new LanCore(b);
        for (int round = 0; round < 2; round++) { // the port must be reusable
            host.host();
            guest.join("127.0.0.1");
            a.expect("open"); b.expect("open");
            guest.send("{\"k\":\"hello\"}"); a.expect("msg:{\"k\":\"hello\"}");
            for (int i = 0; i < 200; i++) host.send("state " + i + " سلام");
            for (int i = 0; i < 200; i++) b.expect("msg:state " + i + " سلام");
            guest.close(); a.expect("closed");
            if (!b.q.isEmpty()) throw new AssertionError("closing side must stay quiet");
        }
        host.shutdown(); guest.shutdown();
        System.out.println("LAN TEST PASSED");
    }
}
