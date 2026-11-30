package com.altdesigncreative.airmed;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IconeTemaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
