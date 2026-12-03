import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from account_alert_email import notify,PREFIX
class EmailTests(unittest.TestCase):
    def test_one_link_only_notification_per_refresh_and_retry_after_failure(self):
        with TemporaryDirectory() as directory:
            path=Path(directory)/'queue.json';sent=[];notice={'id':'a'*64,'url':PREFIX+'a'*64,'has_changes':True,'published_at':'2026-12-02T12:00:00Z'}
            def sender(item):sent.append(item.copy())
            self.assertEqual(notify(notice,sender,path)['state'],'queued');self.assertEqual(notify(notice,sender,path)['state'],'already-queued');self.assertEqual(len(sent),1)
            self.assertEqual(set(sent[0]),{'id','url','published_at'});self.assertNotIn('100000',path.read_text())
            other={**notice,'id':'b'*64,'url':PREFIX+'b'*64}
            def fail(_):raise RuntimeError('fake offline')
            self.assertEqual(notify(other,fail,path)['state'],'failed');self.assertEqual(notify(other,sender,path)['state'],'queued')
    def test_no_email_without_changes_and_no_external_links(self):
        with TemporaryDirectory() as directory:
            path=Path(directory)/'queue.json'
            def forbidden(_):self.fail('should not send')
            self.assertEqual(notify(None,forbidden,path)['state'],'not-needed')
            notice={'id':'a'*64,'url':PREFIX+'a'*64,'has_changes':False,'published_at':'2026-12-02T12:00:00Z'}
            notify(notice,forbidden,path)
            with self.assertRaises(ValueError):notify({**notice,'url':'https://evil.example'},forbidden,path)
if __name__=='__main__':unittest.main()
