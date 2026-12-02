# ClaraFluxo

Aplicativo web para controle simples de despesas mensais, parcelamentos e recorrências, cartões de crédito com geração automática de fatura, conciliação de contas correntes, relatórios visuais de fluxo de caixa e alertas inteligentes de vencimentos.

## Desenvolvimento local

```bash
npm install
npm run dev
```

O app estará disponível em `http://localhost:3000`.

## Build de produção (`dist/index.html`)

```bash
npm run build
```

Os arquivos estáticos finais (incluindo o `index.html` pronto para hospedagem) são gerados na pasta `dist/`.

## Como publicar no GitHub e na Vercel

### 1. Enviar o projeto para o GitHub

```bash
git init
git add .
git commit -m "chore: estrutura inicial do ClaraFluxo"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git push -u origin main
```

### 2. Publicar na Vercel

1. Acesse [vercel.com](https://vercel.com) e clique em **Add New → Project**.
2. Importe o repositório do GitHub.
3. A Vercel detecta automaticamente o `vercel.json` já incluído na raiz do projeto:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist` (onde fica o `index.html` final)
4. Clique em **Deploy**.

### 3. Sincronização multi-dispositivo (Firebase)

O aplicativo começa **100% zerado** e utiliza **Firebase Authentication (Login com Google)** e **Cloud Firestore** para sincronizar seus dados automaticamente entre celular e computador.

Para que o login com Google funcione no endereço publicado na Vercel:
1. Abra diretamente [Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/decisive-grove-7qmt3/authentication/settings) no Firebase Console (`decisive-grove-7qmt3`).
2. Em **Authorized domains**, clique em **Add domain** e adicione o domínio gerado pela Vercel (ex.: `despesas-orcin.vercel.app`).
3. Salve e recarregue o app.


