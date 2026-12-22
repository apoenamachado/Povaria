#!/usr/bin/env python3
"""Gera o APK de teste do Povaria (WebView + povaria-teste.html em assets).

Uso: python3 tools/gerar-apk.py <versionCode> <versionName> <saida.apk>
Ex.: python3 tools/gerar-apk.py 5 0.5-teste ~/workspace/your_files/app-povaria-teste-offline/povaria-teste-v05.apk

Assina sempre com povaria-debug.keystore (alias povaria) para cada
versão instalar por cima da anterior. Permissões RECORD_AUDIO (v0.8,
gravação de faixa) e CAMERA (v0.10, gravação de vídeo); o Android
pede só quando a pessoa toca em gravar, nunca na abertura, e o
WebChromeClient concede ao conteúdo após a resposta dela.
Ponte PovariaNativo (v0.13): salvarArquivo grava em Downloads;
escolherArquivo (v0.27) abre o seletor de arquivo do Android
(ACTION_OPEN_DOCUMENT) e devolve o conteúdo ao JS no evento
povaria-arquivo — o input de arquivo dentro do WebView não
abria/não devolvia o zip no aparelho, quebrando Importar
Ritmo/Variação. onShowFileChooser cobre o input comum também.
(MediaStore, sem permissão nova no Android 10+) e
compartilharArquivo abre a folha de compartilhamento — é o que faz
Exportar/Compartilhar (vídeo e MP3) funcionar dentro do WebView,
onde download por link/blob não tem destino.
Ponte PovariaReproducao (v0.48): reprodução NATIVA do loop para
BPM sem alterar o tom — os stems são mixados amostra a amostra
numa thread Java (um relógio só, alinhamento por construção) e
tocados num único AudioTrack MODE_STREAM com
PlaybackParams(speed=taxa, pitch=1.0), o time-stretch do próprio
Android sobre a mixagem inteira. Substitui o WSOLA da v0.47, que
desalinhou os ataques no aparelho dele.
Ponte PovariaGravacao (v0.18): gravação de áudio NATIVA da nova
faixa via AudioRecord (PCM 16 bits, 48 kHz, fonte UNPROCESSED com
reserva MIC, escolha de microfone nativo/conectado quando o
Android expõe os aparelhos). O JS mantém contagem/alinhamento/
ajuste e cai para o WebAudio se a ponte falhar. Vídeo continua no
caminho WebView (trilhas separadas + etapa de ajuste): câmera
nativa completa exigiria CameraX/MediaCodec e remixagem própria,
não testável aqui sem aparelho.
Ferramentas em ~/workspace/.android-build/ (JDK 17 + build-tools 34).
"""
import os, shutil, subprocess, sys, tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
HTML = Path.home() / "workspace/your_files/app-povaria-teste-offline/povaria-teste.html"
KEYSTORE = RAIZ / "povaria-debug.keystore"
ANDROID = Path.home() / "workspace/.android-build"
BT = ANDROID / "sdk/build-tools/34.0.0"
ANDROID_JAR = ANDROID / "sdk/platforms/android-34/android.jar"
JAVA_HOME = ANDROID / "jdk17"

version_code, version_name = sys.argv[1], sys.argv[2]
saida = Path(sys.argv[3]).expanduser()

MANIFEST = f"""<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="br.org.povaria.teste"
    android:versionCode="{version_code}"
    android:versionName="{version_name}">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <application android:label="POV Ritmos" android:icon="@mipmap/ic_launcher"
        android:theme="@android:style/Theme.Material.NoActionBar"
        android:usesCleartextTraffic="false">
        <activity android:name=".MainActivity" android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
"""

MAIN_ACTIVITY = """
package br.org.povaria.teste;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import android.view.KeyEvent;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.PlaybackParams;

public class MainActivity extends Activity {
    private WebView webView;
    private PermissionRequest pedidoPendente;
    private static final int PEDIDO_MIDIA = 1;
    private static final int PEDIDO_GRAVACAO_NATIVA = 2;
    private static final int PEDIDO_ARQUIVO = 3;
    private static final int PEDIDO_ARQUIVO_WEBVIEW = 4;
    private PonteGravacao ponteGravacao;
    private PonteReproducao ponteReproducao;
    private String tipoArquivoPedido = "povaria-ritmo";
    private ValueCallback<Uri[]> retornoArquivoWebView;


    // Ponte de arquivos (v0.13): o conteúdo chama
    // PovariaNativo.salvarArquivo(nome, base64, mime) para exportar
    // vídeo/MP3 para Downloads e compartilharArquivo(...) para a
    // folha de compartilhamento do Android.
    public class PonteArquivos {
        private Uri gravarEmDownloads(String nome, byte[] dados, String mime)
                throws Exception {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues valores = new ContentValues();
                valores.put(MediaStore.Downloads.DISPLAY_NAME, nome);
                valores.put(MediaStore.Downloads.MIME_TYPE, mime);
                valores.put(MediaStore.Downloads.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
                if (uri == null) throw new Exception("MediaStore recusou");
                java.io.OutputStream saida =
                        getContentResolver().openOutputStream(uri);
                saida.write(dados);
                saida.close();
                return uri;
            }
            java.io.File pasta = new java.io.File(
                    getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),
                    "Povaria");
            pasta.mkdirs();
            java.io.File arquivo = new java.io.File(pasta, nome);
            java.io.FileOutputStream saida =
                    new java.io.FileOutputStream(arquivo);
            saida.write(dados);
            saida.close();
            return Uri.fromFile(arquivo);
        }

        private void avisar(final String texto) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Toast.makeText(MainActivity.this, texto,
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void salvarArquivo(String nome, String base64, String mime) {
            try {
                gravarEmDownloads(nome, Base64.decode(base64, Base64.DEFAULT), mime);
                avisar("Salvo em Downloads: " + nome);
            } catch (Exception erro) {
                avisar("Não consegui salvar " + nome);
            }
        }

        // Escolher arquivo (v0.27): o seletor dentro do WebView
        // não abria/não devolvia o zip no aparelho (Importar
        // Ritmo/Variação quebrados). Aqui quem abre é o Android
        // (ACTION_OPEN_DOCUMENT); o conteúdo volta ao JS no
        // evento povaria-arquivo, com tipo, nome e base64 — ou
        // cancelado/erro, para a tela mostrar.
        @JavascriptInterface
        public void escolherArquivo(final String tipo) {
            tipoArquivoPedido = tipo == null ? "povaria-ritmo" : tipo;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent intencao = new Intent(
                                Intent.ACTION_OPEN_DOCUMENT);
                        intencao.addCategory(Intent.CATEGORY_OPENABLE);
                        intencao.setType("*/*");
                        intencao.putExtra(Intent.EXTRA_MIME_TYPES,
                                new String[]{"application/zip",
                                        "application/octet-stream",
                                        "application/x-zip-compressed"});
                        startActivityForResult(
                                intencao, PEDIDO_ARQUIVO);
                    } catch (Exception erro) {
                        avisarArquivo(tipoArquivoPedido, null, null,
                                "seletor indisponivel: "
                                        + erro.getMessage());
                    }
                }
            });
        }

        @JavascriptInterface
        public void compartilharArquivo(String nome, String base64, String mime) {
            try {
                final Uri uri = gravarEmDownloads(
                        nome, Base64.decode(base64, Base64.DEFAULT), mime);
                final String tipo = mime;
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        Intent intencao = new Intent(Intent.ACTION_SEND);
                        intencao.setType(tipo);
                        intencao.putExtra(Intent.EXTRA_STREAM, uri);
                        intencao.addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(
                                intencao, "Compartilhar"));
                    }
                });
            } catch (Exception erro) {
                avisar("Não consegui compartilhar " + nome);
            }
        }
    }


    // Ponte de gravação nativa (v0.18): AudioRecord direto do
    // Android, fora do caminho de áudio do WebView (teto do
    // chiado). PCM 16 bits a 48 kHz, fonte UNPROCESSED (sem eco/
    // ruído/ganho de voz) com reserva para MIC se o aparelho
    // recusar. A thread de leitura acumula o PCM; parar() devolve
    // base64 para o JS montar/aparar como sempre. Cancelar, sair
    // da tela (JS chama cancelar) e onPause/onDestroy soltam o
    // AudioRecord — nenhum recurso fica vazando.
    public class PonteGravacao {
        private AudioRecord gravador;
        private Thread fioLeitura;
        private volatile boolean gravando;
        private volatile long bytesLidos;
        private volatile String ultimoErro = "";
        private java.io.ByteArrayOutputStream pcm;
        private final Object travaPcm = new Object();
        private int taxaAtual = 48000;
        private int canaisAtual = 2;

        @JavascriptInterface
        public boolean disponivel() {
            return true;
        }

        @JavascriptInterface
        public boolean temPermissao() {
            return checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void pedirPermissao() {
            if (temPermissao()) {
                avisarPagina("permissao-ok");
                return;
            }
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    requestPermissions(
                            new String[]{Manifest.permission.RECORD_AUDIO},
                            PEDIDO_GRAVACAO_NATIVA);
                }
            });
        }

        private void avisarPagina(final String tipo) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (webView != null) {
                        webView.evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent("
                                        + "'povaria-gravacao',{detail:{tipo:'"
                                        + tipo + "'}}))",
                                null);
                    }
                }
            });
        }

        private AudioDeviceInfo escolherAparelho(String modo, String rotulo) {
            try {
                AudioManager audio = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (audio == null) return null;
                AudioDeviceInfo[] aparelhos =
                        audio.getDevices(AudioManager.GET_DEVICES_INPUTS);
                AudioDeviceInfo nativo = null;
                AudioDeviceInfo conectado = null;
                for (AudioDeviceInfo aparelho : aparelhos) {
                    int tipo = aparelho.getType();
                    boolean interno = tipo == AudioDeviceInfo.TYPE_BUILTIN_MIC;
                    boolean externo =
                            tipo == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                            || tipo == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || tipo == AudioDeviceInfo.TYPE_USB_DEVICE
                            || tipo == AudioDeviceInfo.TYPE_USB_HEADSET
                            || tipo == AudioDeviceInfo.TYPE_BLE_HEADSET
                            || tipo == AudioDeviceInfo.TYPE_HDMI;
                    if (interno && nativo == null) nativo = aparelho;
                    if (externo && conectado == null) conectado = aparelho;
                    if ("especifico".equals(modo) && rotulo != null
                            && rotulo.length() > 0) {
                        CharSequence nome = aparelho.getProductName();
                        if (nome != null && nome.toString().toLowerCase()
                                .contains(rotulo.toLowerCase())) {
                            return aparelho;
                        }
                    }
                }
                if ("nativo".equals(modo)) return nativo;
                if ("conectado".equals(modo)) return conectado;
                return null;
            } catch (Exception erro) {
                return null;
            }
        }

        private AudioRecord criarGravador(int fonte, int taxa, int canais) {
            int configuracao = canais == 1
                    ? AudioFormat.CHANNEL_IN_MONO
                    : AudioFormat.CHANNEL_IN_STEREO;
            int minimo = AudioRecord.getMinBufferSize(
                    taxa, configuracao, AudioFormat.ENCODING_PCM_16BIT);
            if (minimo <= 0) return null;
            try {
                AudioRecord novo = new AudioRecord(
                        fonte, taxa, configuracao,
                        AudioFormat.ENCODING_PCM_16BIT,
                        Math.max(minimo * 4, taxa));
                if (novo.getState() != AudioRecord.STATE_INITIALIZED) {
                    novo.release();
                    return null;
                }
                return novo;
            } catch (Exception erro) {
                return null;
            }
        }

        // Devolve "ok:<taxa>:<canais>" ou "erro:<motivo>".
        @JavascriptInterface
        public synchronized String iniciar(
                int taxaPedida, int canaisPedidos,
                String modo, String rotulo) {
            pararInterno(false);
            if (!temPermissao()) {
                ultimoErro = "sem-permissao";
                return "erro:sem-permissao";
            }
            int taxa = taxaPedida > 0 ? taxaPedida : 48000;
            int canais = canaisPedidos == 1 ? 1 : 2;
            AudioRecord novo = criarGravador(
                    MediaRecorder.AudioSource.UNPROCESSED, taxa, canais);
            if (novo == null && canais == 2) {
                canais = 1;
                novo = criarGravador(
                        MediaRecorder.AudioSource.UNPROCESSED, taxa, canais);
            }
            if (novo == null) {
                canais = canaisPedidos == 1 ? 1 : 2;
                novo = criarGravador(MediaRecorder.AudioSource.MIC, taxa, canais);
            }
            if (novo == null && canais == 2) {
                canais = 1;
                novo = criarGravador(MediaRecorder.AudioSource.MIC, taxa, canais);
            }
            if (novo == null) {
                ultimoErro = "audio-record";
                return "erro:audio-record";
            }
            AudioDeviceInfo aparelho = escolherAparelho(modo, rotulo);
            if (aparelho != null) {
                try { novo.setPreferredDevice(aparelho); }
                catch (Exception ignorado) { }
            }
            gravador = novo;
            taxaAtual = taxa;
            canaisAtual = canais;
            pcm = new java.io.ByteArrayOutputStream();
            bytesLidos = 0;
            ultimoErro = "";
            gravando = true;
            try {
                gravador.startRecording();
            } catch (Exception erro) {
                ultimoErro = "start:" + erro.getMessage();
                pararInterno(false);
                return "erro:start";
            }
            if (gravador.getRecordingState()
                    != AudioRecord.RECORDSTATE_RECORDING) {
                ultimoErro = "nao-gravando";
                pararInterno(false);
                return "erro:nao-gravando";
            }
            final AudioRecord alvo = gravador;
            final java.io.ByteArrayOutputStream destinoPcm = pcm;
            fioLeitura = new Thread(new Runnable() {
                @Override public void run() {
                    byte[] bloco = new byte[8192];
                    // Só enquanto ESTE gravador for o atual: uma
                    // thread antiga nunca escreve na captura nova
                    // nem segura o microfone da próxima gravação.
                    while (gravando && gravador == alvo) {
                        int lidos;
                        try {
                            lidos = alvo.read(bloco, 0, bloco.length);
                        } catch (Exception erro) {
                            ultimoErro = "leitura:" + erro.getMessage();
                            break;
                        }
                        if (lidos > 0) {
                            bytesLidos += lidos;
                            synchronized (travaPcm) {
                                if (destinoPcm != null) destinoPcm.write(bloco, 0, lidos);
                            }
                        } else if (lidos < 0) {
                            ultimoErro = "leitura:" + lidos;
                            break;
                        }
                    }
                }
            }, "povaria-gravacao");
            fioLeitura.start();
            return "ok:" + taxaAtual + ":" + canaisAtual;
        }

        private synchronized byte[] pararInterno(boolean devolverPcm) {
            gravando = false;
            AudioRecord alvo = gravador;
            gravador = null;
            if (alvo != null) {
                try { alvo.stop(); } catch (Exception ignorado) { }
            }
            Thread fio = fioLeitura;
            fioLeitura = null;
            if (fio != null && fio != Thread.currentThread()) {
                // Interrompe e espera a thread soltar o microfone
                // de verdade antes de liberar: sem isso, a segunda
                // gravação da sessão falhava até trocar o
                // microfone nas Configurações (bug v0.22).
                fio.interrupt();
                try { fio.join(3000); } catch (Exception ignorado) { }
                if (fio.isAlive()) ultimoErro = "thread-leitura-nao-soltou";
            }
            if (alvo != null) {
                try { alvo.release(); } catch (Exception ignorado) { }
            }
            byte[] dados = null;
            synchronized (travaPcm) {
                if (devolverPcm && pcm != null) dados = pcm.toByteArray();
                pcm = null;
            }
            return dados;
        }

        // Para e devolve o PCM16 intercalado em base64 ("" se nada).
        @JavascriptInterface
        public synchronized String parar() {
            byte[] dados = pararInterno(true);
            if (dados == null || dados.length == 0) return "";
            return Base64.encodeToString(dados, Base64.NO_WRAP);
        }

        @JavascriptInterface
        public synchronized void cancelar() {
            pararInterno(false);
        }

        @JavascriptInterface
        public boolean gravando() {
            return gravando;
        }

        // Diagnóstico (v0.24): a tela mostra o motivo exato quando
        // a captura não recebe áudio, em vez de salvar vazio.
        @JavascriptInterface
        public String bytesCapturados() {
            return String.valueOf(bytesLidos);
        }

        @JavascriptInterface
        public String ultimoErro() {
            return ultimoErro == null ? "" : ultimoErro;
        }
    }

    // Ponte de reprodução nativa (v0.48): BPM sem alterar o tom
    // pelo caminho do próprio Android. O JS decodifica os stems
    // (como sempre) e manda o PCM16 estéreo de cada canal; aqui
    // uma thread mistura todos os canais amostra a amostra a
    // partir de UMA posição global no ciclo — nenhum stem tem
    // relógio próprio, então o alinhamento entre instrumentos é
    // por construção e não deriva. A mixagem sai num único
    // AudioTrack MODE_STREAM com PlaybackParams(speed=taxa do
    // BPM, pitch=1.0): quem estica o tempo é o Android, sobre a
    // mixagem inteira, sem recortar stem por stem (o WSOLA da
    // v0.47 fazia isso no JS e desalinhou os ataques no aparelho).
    // Ganho/mudo entram na mixagem com rampa por bloco (sem
    // clique); canal novo/trocado entra na posição global atual,
    // já alinhado. A thread escreve com uma folga alvo curta
    // (~100 ms) para ganho/mudo responderem sem o atraso de um
    // buffer cheio; o buffer configurado é grande (4x o mínimo)
    // porque o Android exige buffer > velocidade x mínimo para
    // aceitar PlaybackParams com speed > 1 em streaming.
    public class PonteReproducao {
        private class Canal {
            short[] pcm; // intercalado estéreo
            int quadros;
            volatile float ganhoAlvo = 1f;
            float ganhoAtual = 1f;
            volatile boolean repetir = true;
        }

        private final java.util.Map<Integer, Canal> canais =
                new java.util.HashMap<>();
        private final Object trava = new Object();
        private AudioTrack trilha;
        private Thread fioEscrita;
        private volatile boolean tocando;
        private volatile float velocidade = 1f;
        private volatile long posicaoQuadros;
        private volatile long quadrosEscritos;
        private volatile String ultimoErro = "";
        private int taxaAmostragem = 48000;
        private int bufferQuadros;
        // Âncora do ritmo de escrita: quadros consumidos estimados
        // num instante, para manter a folga alvo sem encher o buffer.
        private long ancoraConsumidos;
        private long ancoraTempoNs;

        @JavascriptInterface
        public boolean disponivel() {
            return Build.VERSION.SDK_INT >= 23;
        }

        @JavascriptInterface
        public void limparCanais() {
            synchronized (trava) { canais.clear(); }
        }

        // PCM16 estéreo intercalado em base64, já aparado para a
        // duração do canal (ciclo ou duração própria da faixa).
        @JavascriptInterface
        public String definirCanal(int id, String base64, float ganho,
                                   boolean repetir) {
            try {
                byte[] dados = Base64.decode(base64, Base64.DEFAULT);
                int quadros = dados.length / 4;
                short[] pcm = new short[quadros * 2];
                java.nio.ByteBuffer.wrap(dados)
                        .order(java.nio.ByteOrder.LITTLE_ENDIAN)
                        .asShortBuffer().get(pcm);
                Canal canal = new Canal();
                canal.pcm = pcm;
                canal.quadros = quadros;
                canal.ganhoAlvo = ganho;
                canal.ganhoAtual = ganho;
                canal.repetir = repetir;
                synchronized (trava) { canais.put(id, canal); }
                return "ok:" + quadros;
            } catch (Exception erro) {
                ultimoErro = "canal:" + erro.getMessage();
                return "erro:" + ultimoErro;
            }
        }

        @JavascriptInterface
        public void removerCanal(int id) {
            synchronized (trava) { canais.remove(id); }
        }

        @JavascriptInterface
        public void definirGanho(int id, float ganho) {
            synchronized (trava) {
                Canal canal = canais.get(id);
                if (canal != null) canal.ganhoAlvo = ganho;
            }
        }

        @JavascriptInterface
        public void definirRepetir(int id, boolean repetir) {
            synchronized (trava) {
                Canal canal = canais.get(id);
                if (canal != null) canal.repetir = repetir;
            }
        }

        private PlaybackParams parametros(float velocidadePedida) {
            return new PlaybackParams()
                    .setSpeed(velocidadePedida)
                    .setPitch(1.0f)
                    .setAudioFallbackMode(
                            PlaybackParams.AUDIO_FALLBACK_MODE_FAIL);
        }

        // Troca a velocidade ao vivo, sem reiniciar a trilha: a
        // posição no ciclo continua de onde estava. Devolve
        // "ok" ou "erro:<motivo>" (velocidade fora do que o
        // aparelho aceita mantém a anterior).
        @JavascriptInterface
        public String definirVelocidade(float novaVelocidade) {
            if (!(novaVelocidade > 0f) || novaVelocidade > 8f) {
                ultimoErro = "velocidade-fora-da-faixa";
                return "erro:" + ultimoErro;
            }
            AudioTrack alvo = trilha;
            if (alvo != null && tocando) {
                try {
                    alvo.setPlaybackParams(parametros(novaVelocidade));
                } catch (Exception erro) {
                    ultimoErro = "playback-params:"
                            + erro.getMessage();
                    return "erro:" + ultimoErro;
                }
                // Reancora o ritmo de escrita na velocidade nova.
                ancoraConsumidos = consumidosEstimados();
                ancoraTempoNs = System.nanoTime();
            }
            velocidade = novaVelocidade;
            return "ok";
        }

        private long consumidosEstimados() {
            long decorridoNs = System.nanoTime() - ancoraTempoNs;
            double consumidos = ancoraConsumidos
                    + (decorridoNs / 1.0e9) * taxaAmostragem * velocidade;
            return Math.min(quadrosEscritos, Math.max(0L,
                    Math.round(consumidos)));
        }

        // Buffers reaproveitados entre blocos (v0.49): alocar
        // float[]+short[] a cada bloco (~47x/s) gerava GC e
        // engasgo no aparelho. A lista de canais é copiada sob a
        // trava e a mistura roda fora dela, para definirCanal/
        // ganho não esperarem a mistura inteira.
        private float[] misturaReuso;
        private short[] saidaReuso;

        // Mistura um bloco a partir da posição global. Todos os
        // canais leem da MESMA posição: é o alinhamento. Sem
        // módulo nem divisão por amostra: o índice inicial sai de
        // um módulo por canal/bloco e anda com volta simples; a
        // escala ganho/32768 entra uma vez por canal.
        private short[] misturarBloco(int quadrosBloco) {
            if (misturaReuso == null
                    || misturaReuso.length < quadrosBloco * 2) {
                misturaReuso = new float[quadrosBloco * 2];
                saidaReuso = new short[quadrosBloco * 2];
            }
            float[] mistura = misturaReuso;
            java.util.Arrays.fill(mistura, 0, quadrosBloco * 2, 0f);
            Canal[] lista;
            synchronized (trava) {
                lista = canais.values().toArray(new Canal[0]);
            }
            for (Canal canal : lista) {
                if (canal.quadros <= 0) continue;
                float ganhoInicio = canal.ganhoAtual;
                float ganhoFim = canal.ganhoAlvo;
                if (ganhoInicio == 0f && ganhoFim == 0f) {
                    canal.ganhoAtual = 0f;
                    continue;
                }
                int indice;
                int limite;
                if (canal.repetir) {
                    indice = (int) (posicaoQuadros % canal.quadros);
                    limite = quadrosBloco;
                } else {
                    if (posicaoQuadros >= canal.quadros) {
                        canal.ganhoAtual = ganhoFim;
                        continue;
                    }
                    indice = (int) posicaoQuadros;
                    limite = (int) Math.min(quadrosBloco,
                            canal.quadros - posicaoQuadros);
                }
                float escalaInicio = ganhoInicio / 32768f;
                float passoEscala = (ganhoFim - ganhoInicio)
                        / 32768f / quadrosBloco;
                float escala = escalaInicio;
                short[] pcm = canal.pcm;
                int quadrosCanal = canal.quadros;
                for (int i = 0; i < limite; i++) {
                    escala += passoEscala;
                    mistura[i * 2] += pcm[indice * 2] * escala;
                    mistura[i * 2 + 1] += pcm[indice * 2 + 1] * escala;
                    indice++;
                    if (indice >= quadrosCanal) indice = 0;
                }
                canal.ganhoAtual = ganhoFim;
            }
            short[] saida = saidaReuso;
            for (int i = 0; i < quadrosBloco * 2; i++) {
                float valor = mistura[i];
                if (valor > 1f) valor = 1f;
                if (valor < -1f) valor = -1f;
                saida[i] = (short) (valor * 32767f);
            }
            posicaoQuadros += quadrosBloco;
            return saida;
        }

        // Inicia a reprodução do começo do ciclo, após atrasoMs
        // (a gravação de faixa agenda o play para o fim da
        // contagem). Devolve "ok:<taxa>:<bufferQuadros>" ou erro.
        @JavascriptInterface
        public synchronized String iniciar(int taxaPedida,
                                           float velocidadePedida,
                                           int atrasoMs) {
            pararInterno();
            if (!disponivel()) {
                ultimoErro = "android-sem-playback-params";
                return "erro:" + ultimoErro;
            }
            taxaAmostragem = taxaPedida > 0 ? taxaPedida : 48000;
            int minimo = AudioTrack.getMinBufferSize(
                    taxaAmostragem, AudioFormat.CHANNEL_OUT_STEREO,
                    AudioFormat.ENCODING_PCM_16BIT);
            if (minimo <= 0) {
                ultimoErro = "min-buffer";
                return "erro:" + ultimoErro;
            }
            // Buffer grande para o PlaybackParams aceitar speed
            // alto em streaming (exige > velocidade x mínimo); a
            // folga de escrita continua curta pelo ritmo da thread.
            int bufferBytes = minimo * 4;
            bufferQuadros = bufferBytes / 4;
            AudioTrack nova;
            try {
                nova = new AudioTrack.Builder()
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(
                                        AudioAttributes.CONTENT_TYPE_MUSIC)
                                .build())
                        .setAudioFormat(new AudioFormat.Builder()
                                .setEncoding(
                                        AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(taxaAmostragem)
                                .setChannelMask(
                                        AudioFormat.CHANNEL_OUT_STEREO)
                                .build())
                        .setBufferSizeInBytes(bufferBytes)
                        .setTransferMode(AudioTrack.MODE_STREAM)
                        .build();
            } catch (Exception erro) {
                ultimoErro = "audio-track:" + erro.getMessage();
                return "erro:" + ultimoErro;
            }
            if (nova.getState() != AudioTrack.STATE_INITIALIZED) {
                nova.release();
                ultimoErro = "audio-track-nao-inicializou";
                return "erro:" + ultimoErro;
            }
            try {
                nova.setPlaybackParams(parametros(velocidadePedida));
            } catch (Exception erro) {
                nova.release();
                ultimoErro = "playback-params:" + erro.getMessage();
                return "erro:" + ultimoErro;
            }
            trilha = nova;
            velocidade = velocidadePedida;
            posicaoQuadros = 0;
            quadrosEscritos = 0;
            ultimoErro = "";
            tocando = true;
            final AudioTrack alvo = nova;
            final long comecarEmNs = System.nanoTime()
                    + Math.max(0, atrasoMs) * 1000000L;
            fioEscrita = new Thread(new Runnable() {
                @Override public void run() {
                    // Prioridade de áudio: a escrita não compete
                    // com a interface (v0.49, lentidão relatada).
                    try {
                        android.os.Process.setThreadPriority(
                                android.os.Process
                                        .THREAD_PRIORITY_URGENT_AUDIO);
                    } catch (Exception ignorado) { }
                    // Bloco de 2048 quadros (~43 ms a 48 kHz): metade
                    // das escritas/acordadas da v0.48, ainda curto
                    // para ganho/mudo responderem.
                    final int bloco = 2048;
                    // Pré-enchimento: os primeiros blocos já ficam
                    // prontos para o play sair sem engasgo.
                    for (int i = 0; i < 2 && tocando && trilha == alvo;
                            i++) {
                        short[] dados = misturarBloco(bloco);
                        int escritos = alvo.write(dados, 0, dados.length);
                        if (escritos > 0) quadrosEscritos += escritos / 2;
                    }
                    long esperarNs = comecarEmNs - System.nanoTime();
                    if (esperarNs > 0) {
                        try {
                            Thread.sleep(esperarNs / 1000000L,
                                    (int) (esperarNs % 1000000L));
                        } catch (InterruptedException ignorado) { }
                    }
                    if (!tocando || trilha != alvo) return;
                    ancoraConsumidos = 0;
                    ancoraTempoNs = System.nanoTime();
                    try {
                        alvo.play();
                    } catch (Exception erro) {
                        ultimoErro = "play:" + erro.getMessage();
                        return;
                    }
                    // Folga alvo de 50 ms (v0.49; eram 100 ms):
                    // menos áudio enfileirado à frente = loop mais
                    // perto do instante marcado e ganho/mudo/BPM
                    // respondendo antes, sem esvaziar o buffer.
                    final long folgaAlvo =
                            Math.round(taxaAmostragem * 0.05);
                    while (tocando && trilha == alvo) {
                        short[] dados = misturarBloco(bloco);
                        int escritos = alvo.write(
                                dados, 0, dados.length);
                        if (escritos < 0) {
                            if (tocando) {
                                ultimoErro = "write:" + escritos;
                            }
                            break;
                        }
                        quadrosEscritos += escritos / 2;
                        // Ritmo de escrita: mantém ~50 ms de folga
                        // à frente do consumo estimado, sem encher
                        // o buffer (ganho/mudo respondem rápido).
                        long folga = quadrosEscritos
                                - consumidosEstimados();
                        if (folga > folgaAlvo) {
                            double esperaSeg = (folga - folgaAlvo)
                                    / (taxaAmostragem * velocidade);
                            long esperaMs = Math.min(50L,
                                    Math.max(1L, Math.round(
                                            esperaSeg * 1000)));
                            try {
                                Thread.sleep(esperaMs);
                            } catch (InterruptedException ignorado) { }
                        }
                    }
                }
            }, "povaria-reproducao");
            fioEscrita.start();
            return "ok:" + taxaAmostragem + ":" + bufferQuadros;
        }

        private synchronized void pararInterno() {
            tocando = false;
            AudioTrack alvo = trilha;
            trilha = null;
            if (alvo != null) {
                try { alvo.pause(); } catch (Exception ignorado) { }
                try { alvo.flush(); } catch (Exception ignorado) { }
            }
            Thread fio = fioEscrita;
            fioEscrita = null;
            if (fio != null && fio != Thread.currentThread()) {
                fio.interrupt();
                // Espera curta: quem chama é a ponte JS, síncrona —
                // segurar aqui trava o toque (v0.49).
                try { fio.join(250); } catch (Exception ignorado) { }
            }
            if (alvo != null) {
                try { alvo.stop(); } catch (Exception ignorado) { }
                try { alvo.release(); } catch (Exception ignorado) { }
            }
            posicaoQuadros = 0;
            quadrosEscritos = 0;
        }

        @JavascriptInterface
        public synchronized void parar() {
            pararInterno();
        }

        @JavascriptInterface
        public boolean tocando() {
            return tocando;
        }

        // Diagnóstico para a tela/teste: posição global, quadros
        // escritos, velocidade e último erro, separados por ":".
        @JavascriptInterface
        public String diagnostico() {
            return posicaoQuadros + ":" + quadrosEscritos + ":"
                    + velocidade + ":" + ultimoErro;
        }
    }


    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        webView.addJavascriptInterface(new PonteArquivos(), "PovariaNativo");
        ponteGravacao = new PonteGravacao();
        webView.addJavascriptInterface(ponteGravacao, "PovariaGravacao");
        ponteReproducao = new PonteReproducao();
        webView.addJavascriptInterface(ponteReproducao, "PovariaReproducao");
        webView.setWebViewClient(new WebViewClient());
        // Gravação (getUserMedia): faixa pede microfone; vídeo pede
        // câmera + microfone. O conteúdo pede, o Android confirma
        // com a pessoa e só então concedemos ao WebView.
        webView.setWebChromeClient(new WebChromeClient() {
            // Input de arquivo do conteúdo: sem isto o WebView
            // não abre seletor nenhum (reserva do importar).
            @Override
            public boolean onShowFileChooser(
                    WebView vista,
                    ValueCallback<Uri[]> retorno,
                    FileChooserParams parametros) {
                if (retornoArquivoWebView != null) {
                    retornoArquivoWebView.onReceiveValue(null);
                }
                retornoArquivoWebView = retorno;
                try {
                    Intent intencao = parametros.createIntent();
                    startActivityForResult(
                            intencao, PEDIDO_ARQUIVO_WEBVIEW);
                    return true;
                } catch (Exception erro) {
                    retornoArquivoWebView = null;
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                boolean querAudio = false;
                boolean querVideo = false;
                for (String recurso : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(recurso)) {
                        querAudio = true;
                    }
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(recurso)) {
                        querVideo = true;
                    }
                }
                if (!querAudio && !querVideo) {
                    request.deny();
                    return;
                }
                java.util.List<String> faltando = new java.util.ArrayList<>();
                if (querAudio && checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
                    faltando.add(Manifest.permission.RECORD_AUDIO);
                }
                if (querVideo && checkSelfPermission(Manifest.permission.CAMERA)
                        != PackageManager.PERMISSION_GRANTED) {
                    faltando.add(Manifest.permission.CAMERA);
                }
                if (faltando.isEmpty()) {
                    request.grant(request.getResources());
                } else {
                    pedidoPendente = request;
                    requestPermissions(
                            faltando.toArray(new String[0]),
                            PEDIDO_MIDIA);
                }
            }
        });
        setContentView(webView);
        webView.loadUrl("file:///android_asset/povaria-teste.html");
    }

    private static String escaparJs(String texto) {
        if (texto == null) return "";
        return texto.replace("\\\\", "\\\\\\\\")
                .replace("'", "\\'")
                .replace("\\n", "\\\\n")
                .replace("\\r", "\\\\r");
    }

    private void avisarArquivo(final String tipo, final String nome,
                               final String base64, final String erro) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (webView == null) return;
                String detalhe;
                if (erro != null && erro.equals("cancelado")) {
                    detalhe = "{tipo:'" + escaparJs(tipo)
                            + "',cancelado:true}";
                } else if (erro != null) {
                    detalhe = "{tipo:'" + escaparJs(tipo)
                            + "',erro:'" + escaparJs(erro) + "'}";
                } else {
                    detalhe = "{tipo:'" + escaparJs(tipo)
                            + "',nome:'" + escaparJs(nome)
                            + "',base64:'" + base64 + "'}";
                }
                webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent("
                                + "'povaria-arquivo',{detail:"
                                + detalhe + "}))",
                        null);
            }
        });
    }

    private String nomeDoArquivo(Uri uri) {
        try {
            android.database.Cursor cursor = getContentResolver().query(
                    uri, null, null, null, null);
            if (cursor != null) {
                try {
                    int coluna = cursor.getColumnIndex(
                            android.provider.OpenableColumns.DISPLAY_NAME);
                    if (coluna >= 0 && cursor.moveToFirst()) {
                        String nome = cursor.getString(coluna);
                        if (nome != null && nome.length() > 0) return nome;
                    }
                } finally {
                    cursor.close();
                }
            }
        } catch (Exception ignorado) { }
        return "povaria.zip";
    }

    @Override
    protected void onActivityResult(int codigo, int resultado,
                                    Intent dados) {
        super.onActivityResult(codigo, resultado, dados);
        if (codigo == PEDIDO_ARQUIVO_WEBVIEW) {
            // Input de arquivo comum do WebView (reserva).
            if (retornoArquivoWebView != null) {
                Uri[] uris = null;
                if (resultado == RESULT_OK && dados != null
                        && dados.getData() != null) {
                    uris = new Uri[]{dados.getData()};
                }
                retornoArquivoWebView.onReceiveValue(uris);
                retornoArquivoWebView = null;
            }
            return;
        }
        if (codigo != PEDIDO_ARQUIVO) return;
        final String tipo = tipoArquivoPedido;
        if (resultado != RESULT_OK || dados == null
                || dados.getData() == null) {
            avisarArquivo(tipo, null, null, "cancelado");
            return;
        }
        final Uri uri = dados.getData();
        // Lê fora da thread da tela: zip de ritmo pode ter MBs.
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    java.io.InputStream entrada =
                            getContentResolver().openInputStream(uri);
                    if (entrada == null) {
                        throw new Exception("arquivo nao abriu");
                    }
                    java.io.ByteArrayOutputStream saida =
                            new java.io.ByteArrayOutputStream();
                    byte[] bloco = new byte[65536];
                    int lidos;
                    while ((lidos = entrada.read(bloco)) > 0) {
                        saida.write(bloco, 0, lidos);
                    }
                    entrada.close();
                    avisarArquivo(tipo, nomeDoArquivo(uri),
                            Base64.encodeToString(
                                    saida.toByteArray(), Base64.NO_WRAP),
                            null);
                } catch (Exception erro) {
                    avisarArquivo(tipo, null, null,
                            String.valueOf(erro.getMessage()));
                }
            }
        }, "povaria-arquivo").start();
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permissoes,
                                           int[] resultados) {
        super.onRequestPermissionsResult(codigo, permissoes, resultados);
        if (codigo == PEDIDO_GRAVACAO_NATIVA && ponteGravacao != null) {
            boolean concedido = resultados.length > 0
                    && resultados[0] == PackageManager.PERMISSION_GRANTED;
            ponteGravacao.avisarPagina(
                    concedido ? "permissao-ok" : "permissao-negada");
            return;
        }
        if (codigo == PEDIDO_MIDIA && pedidoPendente != null) {
            boolean concedido = resultados.length > 0;
            for (int resultado : resultados) {
                if (resultado != PackageManager.PERMISSION_GRANTED) {
                    concedido = false;
                }
            }
            if (concedido) {
                pedidoPendente.grant(pedidoPendente.getResources());
            } else {
                pedidoPendente.deny();
            }
            pedidoPendente = null;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Sair do app no meio da gravação nativa solta o microfone.
        if (ponteGravacao != null) ponteGravacao.cancelar();
    }

    @Override
    protected void onDestroy() {
        if (ponteGravacao != null) ponteGravacao.cancelar();
        if (ponteReproducao != null) ponteReproducao.parar();
        super.onDestroy();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
"""


def rodar(*cmd, **kw):
    print("+", " ".join(str(c) for c in cmd))
    env = {**os.environ, "JAVA_HOME": str(JAVA_HOME),
           "PATH": f"{JAVA_HOME}/bin:{os.environ.get('PATH', '')}"}
    subprocess.run([str(c) for c in cmd], check=True, env=env, **kw)


with tempfile.TemporaryDirectory() as tmp:
    t = Path(tmp)
    (t / "AndroidManifest.xml").write_text(MANIFEST, encoding="utf-8")
    fonte = t / "br/org/povaria/teste"
    fonte.mkdir(parents=True)
    (fonte / "MainActivity.java").write_text(MAIN_ACTIVITY, encoding="utf-8")

    # Ícone do aparelho (v0.45, pedido dele): o 4 "Com
    # Instrumentos" da Roda do Loop, nome POV Ritmos. A arte
    # entra a 82% sobre o fundo preto para a máscara
    # circular/arredondada dos launchers não cortar a roda.
    from PIL import Image
    arte = Image.open(
        RAIZ / "frontend/assets/marca/icone-aparelho-512.png"
    ).convert("RGB")
    lado = min(arte.size)
    arte = arte.crop(((arte.width - lado) // 2, (arte.height - lado) // 2,
                      (arte.width + lado) // 2, (arte.height + lado) // 2))
    fundo = arte.getpixel((4, 4))
    for densidade, tamanho in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96),
                               ("xxhdpi", 144), ("xxxhdpi", 192)):
        icone_dir = t / f"res/mipmap-{densidade}"
        icone_dir.mkdir(parents=True)
        img = Image.new("RGB", (tamanho, tamanho), fundo)
        interno = round(tamanho * 0.82)
        img.paste(arte.resize((interno, interno), Image.LANCZOS),
                  ((tamanho - interno) // 2, (tamanho - interno) // 2))
        img.save(icone_dir / "ic_launcher.png")

    rodar(BT / "aapt2", "compile", "--dir", t / "res", "-o", t / "res.zip")
    assets = t / "assets"
    assets.mkdir()
    shutil.copy(HTML, assets / "povaria-teste.html")
    rodar(BT / "aapt2", "link", "-o", t / "base.apk",
          "-I", ANDROID_JAR, "--manifest", t / "AndroidManifest.xml",
          "-A", assets, t / "res.zip")

    classes = t / "classes"
    classes.mkdir()
    rodar(JAVA_HOME / "bin/javac", "-source", "8", "-target", "8",
          "-classpath", ANDROID_JAR, "-d", classes, fonte / "MainActivity.java")
    # TODOS os .class: a classe anônima do WebChromeClient vira
    # MainActivity$1.class; passar só MainActivity.class gerou a v0.8
    # sem ela no dex e o app fechava ao abrir (NoClassDefFoundError).
    arquivos_class = sorted(classes.rglob("*.class"))
    assert arquivos_class, "nenhum .class compilado"
    rodar(BT / "d8", "--lib", ANDROID_JAR, "--output", t, *arquivos_class)

    import zipfile
    with zipfile.ZipFile(t / "base.apk", "a") as apk:
        apk.write(t / "classes.dex", "classes.dex")

    rodar(BT / "zipalign", "-f", "4", t / "base.apk", t / "alinhado.apk")
    saida.parent.mkdir(parents=True, exist_ok=True)
    rodar(BT / "apksigner", "sign",
          "--ks", KEYSTORE, "--ks-key-alias", "povaria",
          "--ks-pass", "pass:android", "--key-pass", "pass:android",
          "--out", saida, t / "alinhado.apk")
    rodar(BT / "apksigner", "verify", "--verbose", saida)

print(f"{saida} {saida.stat().st_size} bytes")
