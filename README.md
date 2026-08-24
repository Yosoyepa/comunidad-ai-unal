# 🚀 Arquitectura y Aprovisionamiento Automatizado - Servidor Discord Comunidad AI

Este proyecto contiene la suite completa de aprovisionamiento, gobernanza, seguridad, asistente de IA multi-proveedor (A2A) y bot oficial para el servidor de Discord de la **Comunidad de Inteligencia Artificial (UNAL AI)**.

Construido con **Node.js 24**, **TypeScript** y el SDK oficial **discord.js v14** sobre la **API REST de Discord v10**.

---

## 📁 Estructura del Proyecto

```text
comunidad-ai-unal/
├── .github/
│   └── workflows/
│       ├── ci.yml                    # Integración Continua (Build y Typecheck en Node 24)
│       └── daily-arxiv-papers.yml    # Cron diario de difusión de papers de arXiv
├── docs/
│   └── deployment-bot-hosting.md     # Guía paso a paso para Bot-Hosting.net Starter+
├── src/
│   ├── commands/
│   │   └── slashCommands.ts          # Comandos Slash (/preguntar-ia, /resumir-paper, /hermes, etc.)
│   ├── config/
│   │   ├── serverStructure.ts        # Definición de roles, categorías, canales, permisos y AutoMod
│   │   └── projectCategories.ts      # Categorías de la Vitrina y su enrutamiento a canales
│   ├── cron/
│   │   ├── arxivFeed.ts              # Scraper y difusor de papers de arXiv (Forum y Text)
│   │   └── communityReleases.ts      # Vigila releases de los proyectos de la Vitrina (data/projects.json)
│   ├── handlers/
│   │   ├── interactionHandler.ts     # Manejador interactivo de botones y menús multi-rol
│   │   └── ticketHandler.ts          # Sistema de tickets de soporte privados
│   ├── services/
│   │   ├── aiAssistantService.ts     # Enrutador A2A en cascada (Gemini -> Groq -> OpenRouter)
│   │   ├── hermesPointsService.ts    # Motor de sabiduría y puntos Hermes UNAL
│   │   ├── roleService.ts            # Sincronización idempotente de roles
│   │   ├── channelService.ts         # Aprovisionamiento jerárquico de canales
│   │   ├── autoModService.ts         # Reglas de filtrado de API keys y Anti-Spam
│   │   ├── rolePanelService.ts       # Despliegue de paneles interactivos de bienvenida
│   │   ├── showcaseService.ts        # Panel permanente de la Vitrina de Proyectos
│   │   └── welcomeService.ts         # Publicación de guías y normativas
│   ├── utils/
│   │   └── logger.ts                 # Logger con códigos ANSI
│   ├── bot.ts                        # Punto de entrada principal del bot
│   ├── provision.ts                  # Orquestador de aprovisionamiento del servidor
│   ├── refreshPanels.ts              # Refresco de paneles interactivos
│   └── testConnection.ts             # Script de validación de conexión
├── .env.example                      # Plantilla de variables de entorno
├── package.json                      # Dependencias, engines (Node 24) y scripts de producción
└── tsconfig.json                     # Configuración del compilador TypeScript
```

---

## ⚡ Comandos Disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run deploy:start` | **Comando de Producción**: Instala dependencias (`npm ci`), compila (`npm run build`) y arranca el bot (`node dist/bot.js`). |
| `npm start` | Inicia el bot en producción a partir de los archivos JavaScript compilados en `dist/`. |
| `npm run start:dev` | Inicia el bot en modo desarrollo con `ts-node`. |
| `npm run build` | Compila el código TypeScript a JavaScript en `./dist`. |
| `npm run feed:arxiv` | Consulta la API de arXiv y publica 3 papers recientes de IA en `#📚┃papers-y-investigacion`. |
| `npm run watch:releases` | Vigila las releases de los proyectos de la Vitrina (`data/projects.json`) y anuncia las nuevas en el canal de cada categoría. |
| `npm run refresh:panels` | Limpia y republica los paneles interactivos de auto-asignación de roles en `#👋┃bienvenida-y-roles` y actualiza el panel de la Vitrina en `#💡┃showcase-proyectos`. |
| `npm run provision` | Ejecuta el aprovisionamiento completo (Roles, Canales, AutoMod y Paneles). |
| `npm run test:connection` | Verifica la autenticación del bot, pertenencia al servidor y permisos de Administrador. |

---

## 🏗️ Vitrina de Proyectos de la Comunidad

La vitrina deja que los miembros postulen sus proyectos open-source para que el bot
los anuncie y difunda sus releases en el canal de su categoría.

**Flujo de aprobación (merge = aprobación, cero tokens extra):**

1. El miembro llena el Issue Form [`postular-proyecto.yml`](.github/ISSUE_TEMPLATE/postular-proyecto.yml)
   (botón "🏗️ Postular mi proyecto" en el panel de `#💡┃showcase-proyectos`).
2. El equipo de moderación revisa la postulación (repo público, ≥1 release, un proyecto por miembro).
3. Al aprobar, un PR agrega la entrada a `data/projects.json`. El merge ES la aprobación.
4. Cada 6 horas, el workflow **Vitrina — Release Watch** anuncia las releases nuevas
   en el canal de la categoría (`src/config/projectCategories.ts` define el enrutamiento).
   Los proyectos con `channelFragment` explícito (como WCT) van a su canal designado.
5. Para retirar un proyecto: etiqueta `retirado` en el issue → se marca en el registro
   y el watcher deja de anunciarlo sin borrar su historial.

---

## 🌐 Despliegue en Producción

### Bot-Hosting.net (Starter+)
Para desplegar este bot 24/7 en **Bot-Hosting.net** mediante integración continua con GitHub:
👉 Consulta la guía completa en [docs/deployment-bot-hosting.md](file:///home/jandradeu/Documentos/proyecto_comunidad_ai_discord/docs/deployment-bot-hosting.md).

---

## 🛡️ Características de Seguridad y Gobernanza

1. **Jerarquía de Permisos Zero Trust**:
   - Acceso restringido por defecto en categorías privadas (`🔒 ADMINISTRACIÓN & LOGS`).
   - Canales de solo lectura para `@everyone` en `#📜┃reglas-y-normas`, `#📢┃anuncios-oficiales`, `#👋┃bienvenida-y-roles`, `#🔗┃recursos-y-links` y `#🎫┃abrir-ticket`.
2. **AutoMod Especializado en IA**:
   - **Bloqueo de fuga de API Keys**: Detecta y bloquea cadenas con formato de OpenAI (`sk-proj-*`, `sk-*`), Anthropic (`sk-ant-*`), Hugging Face (`hf_*`), Google (`AIzaSy*`) y GitHub (`ghp_*`).
   - **Anti-Spam & Phishing**: Bloqueo de invitaciones externas a otros servidores y estafas cripto/airdrop.
   - **Anti-Raid / Mention Spam**: Bloqueo automático ante exceso de menciones en un solo mensaje.
3. **Idempotencia Completa**:
   - El aprovisionador sincroniza y actualiza la estructura sin duplicar canales ni roles existentes.
