package com.altdesigncreative.airmed;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(IconeTemaPlugin.class);
        registerPlugin(BiometriaPlugin.class);
        registerPlugin(AbrirLinkPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
