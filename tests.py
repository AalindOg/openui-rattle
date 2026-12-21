"""Black-box tests. Every assertion is against a frame from the native process."""
import os
import re
import select
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXE = HERE / 'ripple'
RS = b'\x1e'


def plain(frame):
    return re.sub(r'\x1b\[[0-9;]*m', '', frame.decode())


def replay(data):
    out = subprocess.run([EXE], input=data, capture_output=True, check=True, timeout=4)
    assert not out.stderr and out.stdout.endswith(RS)
    return [plain(f) for f in out.stdout.split(RS)[:-1]]


class Ripple(unittest.TestCase):
    def test_live_pipe(self):
        with subprocess.Popen([EXE], stdin=-1, stdout=-1, bufsize=0) as p:
            def update(chunk):
                p.stdin.write(chunk)
                buf = b''
                while RS not in buf:
                    self.assertTrue(select.select([p.stdout], [], [], 2)[0], 'no frame before EOF')
                    part = os.read(p.stdout.fileno(), 8192)
                    self.assertTrue(part)
                    buf += part
                self.assertIn(b'\x1b[', buf)
                self.assertEqual(buf.count(RS), 1)
                return plain(buf[:-1])
            try:
                self.assertIn('title', update(b'root = Stack([title, pause, more])\n'))
                self.assertIn('Deploy', update(b'title = Heading("Deploy'))
                update(b'ment")\n')
                self.assertIn('Pause rollout', update(b'pause = Button("Pause rollout", "pause")\n'))
                ack = update(b':click pause\n')
                self.assertIn('ACK pause', ack)
                self.assertIn('more', ack)
                self.assertIsNone(p.poll())
                self.assertIn('Still streaming', update(b'more = Text("Still streaming \xe2'))
                f = update(b'\x9c\x93")\n')
                for s in ['Deployment', 'Still streaming ✓', 'ACK pause', 'ready']:
                    self.assertIn(s, f)
            finally:
                p.stdin.close()
                self.assertEqual(p.wait(timeout=2), 0)

    def test_scoped_click(self):
        frames = replay(b'root=Stack([a])\nb=Button("Hidden","stop")\n:click stop\na=Button("Show","go")\n:click go\n')
        self.assertEqual(len(frames), 5)
        self.assertNotIn('ACK stop', frames[2])
        self.assertIn('ACK go', frames[4])

    def test_nested_and_escapes(self):
        f = replay(b'root=Stack([Card([Heading("Hi"), x]), Divider(), Text("end")])\nx=Text("a,b) \\"quoted\\" \\\\ ok")')[-1]
        self.assertLess(f.index('Hi'), f.index('a,b)'))
        self.assertIn('"quoted" \\ ok', f)
        self.assertLess(f.index('a,b)'), f.index('end'))

    def test_reconcile(self):
        frames = replay(b'root=Stack([s, c, m])\ns=Slider("Rate",2,0,10)\nc=Checkbox("Mute",false)\n:set s 7\n:toggle c\ns=Slider("Rate",1,0,10)\nm=Meter("Done",5,10)\ns=Slider("Rate",1,0,4)\n:default s\n')
        self.assertIn('7 / 10', frames[6])
        self.assertIn('[x] Mute', frames[6])
        self.assertIn('50%', frames[6])
        self.assertIn('4 / 4', frames[7])
        self.assertIn('1 / 4', frames[8])

    def test_recovery(self):
        frames = replay(b'root=Stack([x,root])\nx=Text("Keep")\nx=Button("Bad")\nx=Text("open\nx=Text("Fixed")\n')
        self.assertIn('cycle', frames[-1])
        self.assertIn('Keep', frames[2])
        self.assertIn('Keep', frames[3])
        self.assertIn('Fixed', frames[-1])

    def test_control_safety_and_limits(self):
        frames = replay(b'root=Text("one\x1e\x1b[2Jtwo")\n' + b'A'*20000 + b'\nroot=Text("ok")\n')
        self.assertNotIn('\x1b', frames[0])
        self.assertIn('ok', frames[-1])
        self.assertTrue(any('limit' in f for f in frames))
        self.assertNotIn('ready', replay(b'root=Meter("Bad",1,0)\n')[-1])

    def test_ansi_terminal(self):
        import pty
        master, slave = pty.openpty()
        try:
            subprocess.run([EXE], input=b'root=Button("Pause rollout","pause")\n:click pause\n',
                           stdout=slave, check=True, timeout=3)
            buf = b''
            while select.select([master], [], [], 0.1)[0]:
                buf += os.read(master, 4096)
            self.assertEqual(buf.count(b'\x1b[2J\x1b[H'), 2)
            self.assertIn(b'ACK pause', buf)
            self.assertNotIn(RS, buf)
        finally:
            os.close(master)
            os.close(slave)

    def test_budget_and_reset(self):
        tree = ['root=n0'] + [f'n{i}=Stack([n{i+1},n{i+1}])' for i in range(10)]
        frames = replay(('\n'.join(tree) + '\nn10=Code("leaf")\n:reset\nroot=Text("again")\n').encode())
        self.assertIn('render limit', frames[-3])
        self.assertNotIn('leaf', frames[-2])
        self.assertIn('again', frames[-1])

    def test_example(self):
        f = replay((HERE/'rollout.openui').read_bytes())[-1]
        self.assertIn('ready', f)
        self.assertIn('Pause rollout', f)


if __name__ == '__main__':
    unittest.main(verbosity=2)
