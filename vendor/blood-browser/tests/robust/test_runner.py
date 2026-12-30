import os
import unittest

from cases import CHARSETS, generate, TARGETS
from run import ddmin, schedule, run, Pool


class TestRunner(unittest.TestCase):
    def test_minimize(self):
        self.assertEqual(ddmin('xyz!foo', lambda s: '!' in s), '!')
        self.assertEqual(ddmin(b'abc', lambda s: True), b'')

    def test_schedule(self):
        self.assertEqual(len(CHARSETS), 40)
        all_cases = schedule(1, (1, 1), TARGETS)
        shards = [schedule(1, (i+1, 7), TARGETS) for i in range(7)]
        for i in range(2*len(TARGETS)):
            case = next(all_cases)
            self.assertEqual(case, next(shards[i%7]))
            self.assertEqual(generate(*case[1:]), generate(*case[1:]))

    @unittest.skipUnless(os.environ.get('BROWSER'), 'set BROWSER to the release executable')
    def test_real_worker(self):
        pool = Pool(os.environ['BROWSER'], 5)
        self.addCleanup(pool.close)
        for k, s in [('html', 5), ('enc:UTF-16BE', 4), ('layout', 7), ('png', 9), ('cookie', 1)]:
            answer = run(pool, generate(k, s))
            self.assertEqual(answer.get('status'), 'None', answer)
            self.assertGreater(answer['size'], 0)
            self.assertGreater(answer['peak'], 0)
        self.assertIsNone(pool.worker)
        self.assertEqual(run(pool, dict(job=dict(what='Evaluate', html='', source='1')))['status'], 'None')


if __name__ == '__main__':
    unittest.main()
