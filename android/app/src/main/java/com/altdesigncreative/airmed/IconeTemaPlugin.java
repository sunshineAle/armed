package com.altdesigncreative.airmed;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Troca o ícone da tela inicial para o do tema escolhido no app (uma "activity-alias" por tema). */
@CapacitorPlugin(name = "IconeTema")
public class IconeTemaPlugin extends Plugin {
    private static final String[] TEMAS = { "ervas", "manto", "poco", "flores" };
    private static final String[] NOMES = { "TemaErvas", "TemaManto", "TemaPoco", "TemaFlores" };

    private ComponentName componente(Context ctx, int i) {
        return new ComponentName(ctx, ctx.getPackageName() + "." + NOMES[i]);
    }

    @PluginMethod
    public void atual(PluginCall call) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        String tema = "ervas";
        for (int i = 0; i < TEMAS.length; i++) {
            int estado = pm.getComponentEnabledSetting(componente(ctx, i));
            boolean ligado = estado == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                || (estado == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && i == 0);
            if (ligado) { tema = TEMAS[i]; break; }
        }
        JSObject r = new JSObject();
        r.put("tema", tema);
        call.resolve(r);
    }

    @PluginMethod
    public void trocar(PluginCall call) {
        String tema = call.getString("tema", "ervas");
        int alvo = 0;
        for (int i = 0; i < TEMAS.length; i++) if (TEMAS[i].equals(tema)) alvo = i;
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        // Liga o novo antes de desligar os outros, para nunca ficar sem ícone.
        pm.setComponentEnabledSetting(componente(ctx, alvo), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (int i = 0; i < TEMAS.length; i++) {
            if (i == alvo) continue;
            pm.setComponentEnabledSetting(componente(ctx, i), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        call.resolve();
    }
}
