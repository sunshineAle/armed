package com.altdesigncreative.airmed;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Abre um endereço fora do app (navegador do aparelho). Usado para baixar o APK novo (anotação 14). */
@CapacitorPlugin(name = "AbrirLink")
public class AbrirLinkPlugin extends Plugin {
    @PluginMethod
    public void abrir(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://github.com/sunshineAle/armed/")) { call.reject("Endereço não permitido"); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("Nenhum navegador para abrir o download"); }
    }
}
