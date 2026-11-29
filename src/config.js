// Ajustes públicos do app (nenhum segredo aqui).
// Conexão Google: por decisão do dono (16/11/2026), o Airmed usa por enquanto a MESMA conexão do Dagda Capital.
// A tela do Google mostra o nome Dagda Capital e os dois apps dividem a área oculta do Drive (cada um só mexe nos
// arquivos com o seu próprio nome). Quando o Airmed tiver conexão própria, basta trocar este ID.
export const GOOGLE_CLIENT_ID = '568010206298-fq9n0d7q1kr664p0osjqp8k28ir8kam0.apps.googleusercontent.com'

// Versão do package.json (vite.config.js).
export const VERSAO = typeof __VERSAO__ === 'undefined' ? 'teste' : __VERSAO__
