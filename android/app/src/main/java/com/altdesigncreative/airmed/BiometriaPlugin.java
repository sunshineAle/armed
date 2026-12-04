package com.altdesigncreative.airmed;

import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Digital no app Android (anotação 16). A senha do app fica trancada por uma chave do cofre do Android
 * (Android Keystore) que só abre depois da digital forte. A chave nunca sai do aparelho e deixa de valer
 * se uma digital nova for cadastrada no celular. A senha/PIN continua valendo sempre.
 */
@CapacitorPlugin(name = "Biometria")
public class BiometriaPlugin extends Plugin {
    private static final String CHAVE = "airmed_biometria";
    private static final int FORTE = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    @PluginMethod
    public void disponivel(PluginCall call) {
        int r = BiometricManager.from(getContext()).canAuthenticate(FORTE);
        JSObject o = new JSObject();
        o.put("disponivel", r == BiometricManager.BIOMETRIC_SUCCESS);
        o.put("semCadastro", r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED);
        call.resolve(o);
    }

    @PluginMethod
    public void trancar(PluginCall call) {
        String texto = call.getString("texto");
        if (texto == null) { call.reject("Sem texto", "ERRO"); return; }
        try {
            SecretKey chave = novaChave();
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, chave);
            pedir(call, c, "Ativar a digital", (cifra) -> {
                byte[] ct = cifra.doFinal(texto.getBytes(StandardCharsets.UTF_8));
                JSObject o = new JSObject();
                o.put("ct", Base64.encodeToString(ct, Base64.NO_WRAP));
                o.put("iv", Base64.encodeToString(cifra.getIV(), Base64.NO_WRAP));
                return o;
            });
        } catch (Exception e) {
            call.reject("Não foi possível preparar a digital.", "ERRO", e);
        }
    }

    @PluginMethod
    public void abrir(PluginCall call) {
        try {
            byte[] ct = Base64.decode(call.getString("ct", ""), Base64.NO_WRAP);
            byte[] iv = Base64.decode(call.getString("iv", ""), Base64.NO_WRAP);
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            SecretKey chave = (SecretKey) ks.getKey(CHAVE, null);
            if (chave == null) { call.reject("A digital precisa ser ativada de novo.", "INVALIDADA"); return; }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, chave, new GCMParameterSpec(128, iv));
            pedir(call, c, "Entrar no Airmed", (cifra) -> {
                JSObject o = new JSObject();
                o.put("texto", new String(cifra.doFinal(ct), StandardCharsets.UTF_8));
                return o;
            });
        } catch (KeyPermanentlyInvalidatedException e) {
            apagarChave();
            call.reject("Uma digital nova foi cadastrada no celular. Ative a digital de novo.", "INVALIDADA");
        } catch (Exception e) {
            call.reject("Não foi possível usar a digital.", "ERRO", e);
        }
    }

    @PluginMethod
    public void apagar(PluginCall call) {
        apagarChave();
        call.resolve();
    }

    private interface Depois { JSObject fazer(Cipher cifra) throws Exception; }

    private void pedir(PluginCall call, Cipher cifra, String titulo, Depois depois) {
        FragmentActivity atividade = getActivity();
        atividade.runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt(atividade, ContextCompat.getMainExecutor(atividade), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult resultado) {
                    try {
                        BiometricPrompt.CryptoObject co = resultado.getCryptoObject();
                        call.resolve(depois.fazer(co != null && co.getCipher() != null ? co.getCipher() : cifra));
                    } catch (Exception e) {
                        call.reject("Não foi possível usar a digital.", "ERRO", e);
                    }
                }
                @Override
                public void onAuthenticationError(int codigo, @NonNull CharSequence msg) {
                    boolean cancelou = codigo == BiometricPrompt.ERROR_USER_CANCELED || codigo == BiometricPrompt.ERROR_NEGATIVE_BUTTON || codigo == BiometricPrompt.ERROR_CANCELED;
                    call.reject(msg.toString(), cancelou ? "CANCELADO" : "ERRO");
                }
            });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(titulo)
                .setSubtitle("Use a sua digital")
                .setNegativeButtonText("Usar senha ou PIN")
                .setAllowedAuthenticators(FORTE)
                .build();
            prompt.authenticate(info, new BiometricPrompt.CryptoObject(cifra));
        });
    }

    private SecretKey novaChave() throws Exception {
        apagarChave();
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(CHAVE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        }
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(b.build());
        return g.generateKey();
    }

    private void apagarChave() {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(CHAVE)) ks.deleteEntry(CHAVE);
        } catch (Exception ignorado) { /* nada para apagar */ }
    }
}
