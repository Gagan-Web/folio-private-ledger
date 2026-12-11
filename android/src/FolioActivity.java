package app.folio.privateledger;

import android.app.Activity;
import android.os.Bundle;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.widget.TextView;

public final class FolioActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("https://folio-private-ledger-omega.vercel.app/"));
        open.addCategory(Intent.CATEGORY_BROWSABLE);
        Bundle tabs = new Bundle();
        tabs.putBinder("android.support.customtabs.extra.SESSION", null);
        open.putExtras(tabs);
        open.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xff403078);
        try {
            startActivity(open);
            finish();
        } catch (ActivityNotFoundException error) {
            TextView notice = new TextView(this);
            notice.setText("Install or enable a web browser, then reopen Folio.");
            notice.setPadding(32, 64, 32, 32);
            setContentView(notice);
        }
    }
}