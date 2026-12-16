require('dotenv').config();
const fs = require('fs');
const path = require('path');

const {
    Client,
    GatewayIntentBits,
    Partials,
    REST,
    Routes,
    PermissionFlagsBits,
    ChannelType,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    SlashCommandBuilder,
    AttachmentBuilder,
    MessageFlags
} = require('discord.js');

const { DisTube } = require('distube');
const { YouTubePlugin } = require('@distube/youtube');

// ==========================================
// SERVER CONFIG
// ==========================================

const SERVER_DISPLAY_NAME = 'SERVER';

const OWNER_ROLE = 'A³ | Owner';
const BLACK_OWNER_ROLE = '👑 BLACK OWNER';
const PRIVATE_ROLE = '🔒';

const WELCOME_CHANNEL = '✈︎ 𑁔 Welcome';
const SONGS_CHANNEL = '🎵 𑁔 Songs';
const LOG_CATEGORY = '⇁ 𑁔 Logs';
const TEMP_CHANNEL = '➕ مؤقّتَ';

// إعدادات الترحيب والـ OWNER
const OWNER_USER_ID = '1493231131804303360';

// مسار الصورة المرفقة داخل مجلد البوت (أو ضع رابط صورة في CUSTOM_BANNER_URL إذا فضلت)
const LOCAL_BANNER_PATH = path.join(__dirname, 'image_810889.jpg');
const CUSTOM_BANNER_URL = '';

// إعدادات أوامر القفل والفتح (#قفل / #فتح)
const LOCK_ALLOWED_ROLES = [
    // مثال: '👑 BLACK OWNER',
    // مثال: '123456789012345678'
];

const setupInProgress = new Set();
const previousSongsMap = new Map(); // guildId -> array of previous songs

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function normalizeChannelName(str = '') {
    return str
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

function extractYouTubeUrl(text = '') {
    const match = text.match(
        /(https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)[^\s]+)/i
    );
    return match ? match[1] : null;
}

function getBannerAttachmentAndUrl() {
    if (LOCAL_BANNER_PATH && fs.existsSync(LOCAL_BANNER_PATH)) {
        const fileName = path.basename(LOCAL_BANNER_PATH);
        const attachment = new AttachmentBuilder(LOCAL_BANNER_PATH, { name: fileName });
        return {
            files: [attachment],
            imageUrl: `attachment://${fileName}`
        };
    }

    return {
        files: [],
        imageUrl: CUSTOM_BANNER_URL || null
    };
}

function parseYouTubeCookiesFromEnv() {
    const raw = process.env.YT_COOKIES;
    if (!raw || !raw.trim()) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw);

        if (Array.isArray(parsed)) {
            return parsed.length > 0 ? parsed : null;
        }

        if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed.cookies) && parsed.cookies.length > 0) {
                return parsed.cookies;
            }
            if (typeof parsed.cookie === 'string' && parsed.cookie.trim()) {
                return parsed.cookie.trim();
            }
        }

        console.warn('YT_COOKIES format was not a non-empty JSON array; continuing without cookies.');
        return null;
    } catch (error) {
        console.warn('Invalid YT_COOKIES JSON in environment variables; continuing without cookies.');
        return null;
    }
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildInvites
    ],
    partials: [
        Partials.Message,
        Partials.Channel,
        Partials.Reaction,
        Partials.GuildMember
    ]
});

// ==========================================
// MUSIC SYSTEM
// ==========================================

// YouTube cookies are read from Railway Variables (YT_COOKIES) using a dedicated secondary account.
const youtubeCookies = parseYouTubeCookiesFromEnv();
const youtubePluginOptions = youtubeCookies ? { cookies: youtubeCookies } : {};

const distube = new DisTube(client, {
    plugins: [
        new YouTubePlugin(youtubePluginOptions)
    ]
});

function formatSongItem(song) {
    if (!song) return '`لا يوجد`';
    const title = song.name || 'بدون اسم';
    if (song.url) {
        return `[${title}](${song.url})`;
    }
    return `\`${title}\``;
}

function getTrackPositionsText(guildId, queue) {
    const history = previousSongsMap.get(guildId) || [];
    const currentSong = queue?.songs?.[0] || null;
    const prevSong = history.length ? history[history.length - 1] : null;
    const nextSong = queue?.songs?.[1] || null;

    return (
        `**➡️ يمين (اللي بعدها):** ${formatSongItem(nextSong)}\n` +
        `**⏹️ الحالة الحالية:** ${formatSongItem(currentSong)}\n` +
        `**⬅️ يسار (اللي قبلها):** ${formatSongItem(prevSong)}`
    );
}

distube.on('playSong', (queue, song) => {
    const guildId = queue.id;
    const history = previousSongsMap.get(guildId) || [];
    if (queue.previousSongs && queue.previousSongs.length) {
        const lastPrev = queue.previousSongs[queue.previousSongs.length - 1];
        if (
            lastPrev &&
            (!history.length ||
                history[history.length - 1]?.url !== lastPrev.url ||
                history[history.length - 1]?.name !== lastPrev.name)
        ) {
            history.push(lastPrev);
            if (history.length > 20) history.shift();
            previousSongsMap.set(guildId, history);
        }
    }

    const nextSong = queue.songs?.[1] || null;
    const prevSong = history.length ? history[history.length - 1] : null;

    const embed = new EmbedBuilder()
        .setColor('#071b3a')
        .setTitle(`🎧 ${SERVER_DISPLAY_NAME} | NOW PLAYING`)
        .setDescription(
            `**الأغنية:** ${formatSongItem(song)}\n` +
            `${song.url ? `🔗 **الرابط:** ${song.url}\n` : ''}\n` +
            `**➡️ يمين (اللي بعدها):** ${formatSongItem(nextSong)}\n` +
            `**⬅️ يسار (اللي قبلها):** ${formatSongItem(prevSong)}`
        )
        .addFields(
            { name: '⏱️ المدة', value: `\`${song.formattedDuration || 'غير معروف'}\``, inline: true },
            { name: '👤 بواسطة', value: `${song.user || 'غير معروف'}`, inline: true },
            { name: '🔊 الروم', value: `${queue.voiceChannel || 'غير معروف'}`, inline: true }
        )
        .setThumbnail(song.thumbnail || null)
        .setFooter({ text: `${SERVER_DISPLAY_NAME} MUSIC SYSTEM` })
        .setTimestamp();

    queue.textChannel?.send({ embeds: [embed] }).catch(() => {});
});

distube.on('addSong', (queue, song) => {
    queue.textChannel?.send({
        embeds: [
            new EmbedBuilder()
                .setColor('#071b3a')
                .setDescription(
                    `➕ تمت إضافة ${formatSongItem(song)} إلى قائمة التشغيل.` +
                    (song.url ? `\n🔗 ${song.url}` : '')
                )
        ]
    }).catch(() => {});
});

distube.on('finish', (queue) => {
    previousSongsMap.delete(queue.id);
    queue.textChannel?.send('✅ انتهت قائمة الأغاني بالكامل.').catch(() => {});
});

distube.on('error', (error, queue) => {
    console.error('Music Error:', error);
    const errText = String(error?.message || error || '');
    if (errText.includes('BOT_CHECK') || errText.toLowerCase().includes('not a bot')) {
        console.warn('YouTube BOT_CHECK triggered on server. Verify YT_COOKIES in Railway Variables using a dedicated secondary account.');
    }
    queue?.textChannel?.send('حدث خطأ أثناء تشغيل الأغنية، تأكد من صحة الرابط أو حاول رابط آخر.').catch(() => {});
});

async function playTrackNow(voiceChannel, textChannel, member, queryOrUrl) {
    if (!voiceChannel) {
        throw new Error('يجب أن تدخل روم صوتي أولاً.');
    }

    // أضف الأغنية إلى آخر القائمة ولا تتخطَّ الأغنية الحالية.
    // ينتقل DisTube تلقائياً إلى الأغنية التالية عند انتهاء الحالية.
    await distube.play(voiceChannel, queryOrUrl, {
        member,
        textChannel
    });
}

async function playPreviousSong(guildId, queue, member, textChannel) {
    const history = previousSongsMap.get(guildId) || [];
    if (!history.length) {
        return { ok: false, message: 'لا توجد أغنية سابقة في اليسار.' };
    }

    const prevSong = history.pop();
    previousSongsMap.set(guildId, history);

    const target = prevSong.url || prevSong.name;
    const voiceChannel = member?.voice?.channel || queue?.voiceChannel;

    if (!voiceChannel) {
        return { ok: false, message: 'يجب أن تكون في روم صوتي.' };
    }

    await distube.play(voiceChannel, target, {
        member,
        textChannel,
        skip: true
    });

    return { ok: true, message: `⬅️ تم الرجوع إلى: ${prevSong.name}` };
}

// ==========================================
// SERVER CHANNEL LAYOUT
// ==========================================

const serverLayout = [
    {
        name: '⇁ 𑁔 Info',
        channels: [
            [WELCOME_CHANNEL, 'text'],
            ['📣 𑁔 Announcement', 'text'],
            ['📖 𑁔 Rules', 'text'],
            ['🎉 𑁔 Giveaway', 'text'],
            ['🔮 𑁔 Boost', 'text'],
            ['🔗 𑁔 Discord · Link', 'text']
        ]
    },
    {
        name: '⇁ 𑁔 Main',
        channels: [
            ['💬 𑁔 Chat', 'text'],
            ['📱 𑁔 اذكار', 'text'],
            ['😂 𑁔 Memes', 'text'],
            ['🖼️ 𑁔 عبارات', 'text'],
            ['😂 𑁔 تَكْلِيجات', 'text'],
            ['📷 𑁔 Streak', 'text'],
            ['🚫 𑁔 Gang', 'text'],
            ['📷 𑁔 Clips', 'text'],
            ['🎥 𑁔 Streaming', 'text'],
            [SONGS_CHANNEL, 'text'],
            ['🎵 𑁔 soundcloud', 'text'],
            ['🎥youtube 🎥', 'text']
        ]
    },
    {
        name: '☠️ 𑁔 خطف',
        channels: [
            ['اعلان-الخطف', 'text'],
            ['مطلوب-خطفهم', 'text'],
            ['ضباط', 'text'],
            ['المباحث-العامة', 'text'],
            ['قَطاع-الطوارئ', 'text'],
            ['المدِيريّة-العامة-لمكافحة-المخدرات', 'text'],
            ['وكالة-شؤون-الأفواج-الأمنيّة', 'text']
        ]
    },
    {
        name: '⇁ 𑁔 Privete 🔒',
        private: true,
        channels: [
            ['🔒 𑁔 Chat', 'text'],
            ['🔒 𑁔 Privete Room 2', 'voice']
        ]
    },
    {
        name: '⇁ 𑁔 Game 🍻',
        channels: [
            ['🍻 𑁔 مجلس العووو', 'text'],
            ['🍻 𑁔 الرجاء · عدم · الازعاج', 'text'],
            ['🍻 𑁔 مجلس السطلان و العووو', 'text'],
            ['🚫 𑁔 الرجاء · عدم · الدخول', 'text'],
            ['📷 𑁔 Only Cam', 'text'],
            ['💤', 'voice']
        ]
    },
    {
        name: 'رومات مؤقّته',
        channels: [
            [TEMP_CHANNEL, 'voice']
        ]
    },
    {
        name: '⇁ 𑁔 Warn',
        channels: [
            ['‼️ 𑁔 التّقدِيم · على · مسؤول · التّحاذِير', 'text'],
            ['‼️ 𑁔 Warn · Channel', 'text']
        ]
    }
];

// ==========================================
// LOG CHANNELS
// ==========================================

const logChannels = [
    'member-join',
    'member-leave',
    'member-update',
    'nickname-log',
    'avatar-log',
    'message-delete',
    'message-edit',
    'message-bulk-delete',
    'channel-create',
    'channel-delete',
    'channel-update',
    'role-create',
    'role-delete',
    'role-update',
    'member-role-update',
    'voice-join',
    'voice-leave',
    'voice-move',
    'voice-update',
    'member-ban',
    'member-unban',
    'member-timeout',
    'member-kick',
    'server-update',
    'invite-create',
    'invite-delete',
    'bot-add',
    'emoji-create',
    'emoji-delete',
    'emoji-update',
    'thread-create',
    'thread-delete',
    'thread-update'
];

// ==========================================
// GENERAL HELPERS
// ==========================================

function getRole(guild, name) {
    return guild.roles.cache.find(role => role.name === name) || null;
}

async function getOrCreateCategory(guild, name, overwrites = []) {
    const targetNorm = normalizeChannelName(name);

    let category = guild.channels.cache.find(
        channel =>
            channel.type === ChannelType.GuildCategory &&
            (channel.name === name ||
                (targetNorm && normalizeChannelName(channel.name) === targetNorm))
    );

    if (category) return category;

    console.log('Creating category:', name);

    try {
        category = await guild.channels.create({
            name,
            type: ChannelType.GuildCategory,
            permissionOverwrites: overwrites,
            reason: `${SERVER_DISPLAY_NAME} setup`
        });

        console.log('Created category:', name);
        await sleep(350);
        return category;
    } catch (error) {
        console.error(`Failed to create category "${name}":`, error.message);
        return null;
    }
}

async function getOrCreateChannel(guild, name, type, parent, overwrites = []) {
    const channelType = type === 'voice'
        ? ChannelType.GuildVoice
        : ChannelType.GuildText;

    const targetNorm = normalizeChannelName(name);

    let channel = guild.channels.cache.find(
        item =>
            item.parentId === parent.id &&
            item.type === channelType &&
            (item.name === name ||
                (targetNorm && normalizeChannelName(item.name) === targetNorm))
    );

    if (channel) return channel;

    console.log('Creating channel:', name);

    try {
        channel = await guild.channels.create({
            name,
            type: channelType,
            parent: parent.id,
            permissionOverwrites: overwrites,
            reason: `${SERVER_DISPLAY_NAME} setup`
        });

        console.log('Created channel:', name);
        await sleep(350);
        return channel;
    } catch (error) {
        console.error(`Failed to create channel "${name}":`, error.message);
        return null;
    }
}

// ==========================================
// PRIVATE ROOM PERMISSIONS
// ==========================================

function getPrivateOverwrites(guild) {
    const owner = getRole(guild, OWNER_ROLE);
    const privateRole = getRole(guild, PRIVATE_ROLE);

    const overwrites = [
        {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
        },
        {
            id: client.user.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.Speak
            ]
        }
    ];

    if (owner) {
        overwrites.push({
            id: owner.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.Speak
            ]
        });
    }

    if (privateRole) {
        overwrites.push({
            id: privateRole.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.Speak
            ]
        });
    }

    return overwrites;
}

// ==========================================
// LOG PERMISSIONS
// ==========================================

function getLogOverwrites(guild) {
    const blackOwner = getRole(guild, BLACK_OWNER_ROLE);

    const overwrites = [
        {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
        },
        {
            id: client.user.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.EmbedLinks,
                PermissionFlagsBits.ManageChannels
            ]
        }
    ];

    if (blackOwner) {
        overwrites.push({
            id: blackOwner.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
                PermissionFlagsBits.EmbedLinks
            ]
        });
    }

    return overwrites;
}

// ==========================================
// MUSIC PANEL (3 OPTIONS UNDERNEATH + DIRECT LINK PLAY)
// ==========================================

async function createMusicPanel(channel) {
    const messages = await channel.messages.fetch({ limit: 30 });

    const existing = messages.find(
        message =>
            message.author.id === client.user.id &&
            message.embeds[0]?.title === `🎵 ${SERVER_DISPLAY_NAME} | MUSIC`
    );

    if (existing) return;

    const banner = getBannerAttachmentAndUrl();
    const queue = distube.getQueue(channel.guildId);

    const embed = new EmbedBuilder()
        .setColor('#071b3a')
        .setTitle(`🎵 ${SERVER_DISPLAY_NAME} | MUSIC`)
        .setDescription(
            `ادخل روم صوتي وأرسل **رابط الأغنية من يوتيوب** هنا في الروم، وراح يبحث البوت ويشغلها لك على طول.\n` +
            `تقدر كل شوي ترسل رابط أغنية جديدة وتغير براحتك.\n\n` +
            `${getTrackPositionsText(channel.guildId, queue)}`
        )
        .setThumbnail(channel.guild.iconURL({ size: 256 }) || null)
        .setFooter({ text: `${SERVER_DISPLAY_NAME} SOUND SYSTEM` })
        .setTimestamp();

    if (banner.imageUrl) {
        embed.setImage(banner.imageUrl);
    }

    // الخيارات الثلاثة تحت: يمين (اللي بعدها) | بالنص (إيقاف الأغنية) | يسار (اللي قبلها)
    const controlsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('music_next')
            .setLabel('اللي بعدها ➡️')
            .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
            .setCustomId('music_stop_song')
            .setLabel('⏹️ إيقاف الأغنية')
            .setStyle(ButtonStyle.Danger),

        new ButtonBuilder()
            .setCustomId('music_prev')
            .setLabel('⬅️ اللي قبلها')
            .setStyle(ButtonStyle.Secondary)
    );

    await channel.send({
        embeds: [embed],
        components: [controlsRow],
        files: banner.files
    });
}

// ==========================================
// SERVER SETUP (CHANNELS ONLY)
// ==========================================

async function setupServer(guild) {
    if (setupInProgress.has(guild.id)) {
        throw new Error('Setup is already running.');
    }

    setupInProgress.add(guild.id);

    try {
        console.log('================================');
        console.log(`Starting ${SERVER_DISPLAY_NAME} channels setup...`);
        console.log('================================');

        await guild.channels.fetch().catch(() => {});

        for (const section of serverLayout) {
            console.log('Checking category:', section.name);

            const overwrites = section.private
                ? getPrivateOverwrites(guild)
                : [];

            const category = await getOrCreateCategory(
                guild,
                section.name,
                overwrites
            );

            if (!category) continue;

            for (const [channelName, channelType] of section.channels) {
                const channelOverwrites = section.private
                    ? getPrivateOverwrites(guild)
                    : [];

                await getOrCreateChannel(
                    guild,
                    channelName,
                    channelType,
                    category,
                    channelOverwrites
                );
            }
        }

        console.log('All normal channels checked.');

        const logCategory = await getOrCreateCategory(
            guild,
            LOG_CATEGORY,
            getLogOverwrites(guild)
        );

        if (logCategory) {
            for (const name of logChannels) {
                await getOrCreateChannel(
                    guild,
                    name,
                    'text',
                    logCategory,
                    getLogOverwrites(guild)
                );
            }
        }

        console.log('All log channels checked.');

        const songsChannel = guild.channels.cache.find(
            channel =>
                channel.type === ChannelType.GuildText &&
                (channel.name === SONGS_CHANNEL ||
                    normalizeChannelName(channel.name) === normalizeChannelName(SONGS_CHANNEL))
        );

        if (songsChannel) {
            await createMusicPanel(songsChannel);
        }

        console.log('================================');
        console.log(`${SERVER_DISPLAY_NAME} channels setup completed!`);
        console.log('================================');

        return true;
    } finally {
        setupInProgress.delete(guild.id);
    }
}

// ==========================================
// LOG SYSTEM
// ==========================================

async function sendLog(guild, channelName, description) {
    try {
        const category = guild.channels.cache.find(
            channel =>
                channel.type === ChannelType.GuildCategory &&
                channel.name === LOG_CATEGORY
        );

        if (!category) return;

        const channel = guild.channels.cache.find(
            item =>
                item.name === channelName &&
                item.parentId === category.id
        );

        if (!channel) return;

        const embed = new EmbedBuilder()
            .setColor('#071b3a')
            .setDescription(description)
            .setTimestamp();

        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('Log Error:', error);
    }
}

// ==========================================
// MESSAGE HANDLER (#قفل / #فتح + DIRECT LINK PLAY)
// ==========================================

function resolveConfiguredRoles(guild) {
    if (!Array.isArray(LOCK_ALLOWED_ROLES) || LOCK_ALLOWED_ROLES.length === 0) {
        return [];
    }

    return LOCK_ALLOWED_ROLES
        .map(entry =>
            guild.roles.cache.get(entry) ||
            guild.roles.cache.find(r => r.name === entry)
        )
        .filter(Boolean);
}

client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;

    const content = message.content.trim();

    if (content === '#قفل' || content === '#فتح') {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels) &&
            !message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
            return message.reply('ليس لديك صلاحية استخدام هذا الأمر.').catch(() => {});
        }

        const channel = message.channel;
        if (!channel || channel.type !== ChannelType.GuildText) return;

        const isLock = content === '#قفل';
        const allowedRoles = resolveConfiguredRoles(message.guild);

        try {
            await channel.permissionOverwrites.edit(
                message.guild.roles.everyone,
                {
                    SendMessages: isLock ? false : null
                },
                {
                    reason: `${content} by ${message.author.tag}`
                }
            );

            for (const role of allowedRoles) {
                await channel.permissionOverwrites.edit(
                    role,
                    {
                        SendMessages: isLock ? true : null
                    },
                    {
                        reason: `${content} role allow by ${message.author.tag}`
                    }
                );
            }

            await message.reply(
                isLock
                    ? '🔒 تم قفل الروم بنجاح.'
                    : '🔓 تم فتح الروم بنجاح.'
            ).catch(() => {});
        } catch (error) {
            console.error('Lock/Unlock Error:', error);
            await message.reply('حدث خطأ أثناء تنفيذ الأمر، تأكد من صلاحيات البوت.').catch(() => {});
        }
        return;
    }

    // التشغيل المباشر عند إرسال رابط يوتيوب في روم الأغاني أو الروم الذي يحتوي على لوحة البوت
    const youtubeUrl = extractYouTubeUrl(content);
    const isSongsChannel =
        message.channel.name === SONGS_CHANNEL ||
        normalizeChannelName(message.channel.name) === normalizeChannelName(SONGS_CHANNEL);

    if (youtubeUrl && isSongsChannel) {
        const voiceChannel = message.member?.voice?.channel;
        if (!voiceChannel) {
            const warnMsg = await message.reply('ادخل روم صوتي أولاً عشان يشتغل الرابط على طول.').catch(() => null);
            if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 5000);
            return;
        }

        await message.delete().catch(() => {});

        try {
            await playTrackNow(voiceChannel, message.channel, message.member, youtubeUrl);
        } catch (error) {
            console.error('Direct Link Play Error:', error);
            const errMsg = await message.channel.send('تعذر تشغيل هذا الرابط من يوتيوب.').catch(() => null);
            if (errMsg) setTimeout(() => errMsg.delete().catch(() => {}), 6000);
        }
    }
});

// ==========================================
// WELCOME & MEMBER LOGS
// ==========================================

client.on('guildMemberAdd', async member => {
    try {
        const welcomeChannel = member.guild.channels.cache.find(
            channel =>
                channel.type === ChannelType.GuildText &&
                (channel.name === WELCOME_CHANNEL ||
                    normalizeChannelName(channel.name) === normalizeChannelName(WELCOME_CHANNEL))
        );

        if (welcomeChannel) {
            const ownerTargetId = OWNER_USER_ID || member.guild.ownerId;
            const ownerMention = `<@${ownerTargetId}>`;
            const banner = getBannerAttachmentAndUrl();
            const serverIconUrl = member.guild.iconURL({ size: 256 }) || null;

            const welcomeEmbed = new EmbedBuilder()
                .setColor('#071b3a')
                .setTitle(`WELCOME TO ${SERVER_DISPLAY_NAME}`)
                .setDescription(
                    `- **NAME** ${member} | \`${member.user.username}\`\n` +
                    `- **MEMBER** \`${member.guild.memberCount}\`\n\n` +
                    `**OWNER**\n` +
                    `- **WANTED** ${ownerMention}`
                )
                .setThumbnail(serverIconUrl)
                .setTimestamp();

            if (banner.imageUrl) {
                welcomeEmbed.setImage(banner.imageUrl);
            }

            await welcomeChannel.send({
                content: `${member}`,
                embeds: [welcomeEmbed],
                files: banner.files
            });
        }
    } catch (error) {
        console.error('Welcome Error:', error);
    }

    await sendLog(
        member.guild,
        'member-join',
        `دخل العضو السيرفر: ${member.user.tag}`
    );
});

client.on('guildMemberRemove', async member => {
    await sendLog(
        member.guild,
        'member-leave',
        `غادر العضو السيرفر: ${member.user.tag}`
    );
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
    if (oldMember.nickname !== newMember.nickname) {
        await sendLog(
            newMember.guild,
            'nickname-log',
            `تغير اسم ${newMember.user.tag}\nمن: ${oldMember.nickname || oldMember.user.username}\nإلى: ${newMember.nickname || newMember.user.username}`
        );
    }

    const oldRoles = oldMember.roles.cache;
    const newRoles = newMember.roles.cache;

    const added = newRoles.filter(role => !oldRoles.has(role.id));
    const removed = oldRoles.filter(role => !newRoles.has(role.id));

    for (const role of added.values()) {
        await sendLog(
            newMember.guild,
            'member-role-update',
            `تمت إضافة رتبة **${role.name}** إلى ${newMember.user.tag}`
        );
    }

    for (const role of removed.values()) {
        await sendLog(
            newMember.guild,
            'member-role-update',
            `تمت إزالة رتبة **${role.name}** من ${newMember.user.tag}`
        );
    }

    if (oldMember.user.avatar !== newMember.user.avatar) {
        await sendLog(
            newMember.guild,
            'avatar-log',
            `تغيرت صورة العضو ${newMember.user.tag}`
        );
    }

    if (oldMember.communicationDisabledUntilTimestamp !==
        newMember.communicationDisabledUntilTimestamp) {
        await sendLog(
            newMember.guild,
            'member-timeout',
            `تغيرت حالة التايم أوت للعضو ${newMember.user.tag}`
        );
    }
});

// ==========================================
// MESSAGE LOGS
// ==========================================

client.on('messageDelete', async message => {
    if (!message.guild || message.author?.bot) return;

    await sendLog(
        message.guild,
        'message-delete',
        `تم حذف رسالة من ${message.author?.tag || 'مجهول'} في ${message.channel}`
    );
});

client.on('messageUpdate', async (oldMessage, newMessage) => {
    if (!newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage.content === newMessage.content) return;

    await sendLog(
        newMessage.guild,
        'message-edit',
        `تم تعديل رسالة بواسطة ${newMessage.author?.tag}\nالقناة: ${newMessage.channel}\nقبل: ${oldMessage.content || 'غير متوفر'}\nبعد: ${newMessage.content || 'غير متوفر'}`
    );
});

// ==========================================
// CHANNEL LOGS
// ==========================================

client.on('channelCreate', async channel => {
    if (!channel.guild) return;

    await sendLog(
        channel.guild,
        'channel-create',
        `تم إنشاء قناة: **${channel.name}**`
    );
});

client.on('channelDelete', async channel => {
    if (!channel.guild) return;

    await sendLog(
        channel.guild,
        'channel-delete',
        `تم حذف قناة: **${channel.name}**`
    );
});

client.on('channelUpdate', async (oldChannel, newChannel) => {
    if (!newChannel.guild) return;
    if (oldChannel.name === newChannel.name) return;

    await sendLog(
        newChannel.guild,
        'channel-update',
        `تم تعديل اسم القناة من **${oldChannel.name}** إلى **${newChannel.name}**`
    );
});

// ==========================================
// ROLE LOGS
// ==========================================

client.on('roleCreate', async role => {
    await sendLog(
        role.guild,
        'role-create',
        `تم إنشاء رتبة: **${role.name}**`
    );
});

client.on('roleDelete', async role => {
    await sendLog(
        role.guild,
        'role-delete',
        `تم حذف رتبة: **${role.name}**`
    );
});

client.on('roleUpdate', async (oldRole, newRole) => {
    if (oldRole.name === newRole.name) return;

    await sendLog(
        newRole.guild,
        'role-update',
        `تم تعديل اسم الرتبة من **${oldRole.name}** إلى **${newRole.name}**`
    );
});

// ==========================================
// VOICE LOGS + TEMP ROOMS
// ==========================================

client.on('voiceStateUpdate', async (oldState, newState) => {
    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    const guild = newState.guild || oldState.guild;

    if (!oldState.channel && newState.channel) {
        await sendLog(
            guild,
            'voice-join',
            `دخل ${member.user.tag} إلى ${newState.channel.name}`
        );
    }

    if (oldState.channel && !newState.channel) {
        await sendLog(
            guild,
            'voice-leave',
            `خرج ${member.user.tag} من ${oldState.channel.name}`
        );
    }

    if (oldState.channel && newState.channel &&
        oldState.channel.id !== newState.channel.id) {
        await sendLog(
            guild,
            'voice-move',
            `انتقل ${member.user.tag} من ${oldState.channel.name} إلى ${newState.channel.name}`
        );
    }

    if (
        newState.channel &&
        newState.channel.name === TEMP_CHANNEL &&
        newState.channel.parent
    ) {
        try {
            const tempChannel = await guild.channels.create({
                name: `غرفة-${member.user.username}`,
                type: ChannelType.GuildVoice,
                parent: newState.channel.parent.id,
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        allow: [PermissionFlagsBits.ViewChannel],
                        deny: []
                    },
                    {
                        id: member.id,
                        allow: [
                            PermissionFlagsBits.ViewChannel,
                            PermissionFlagsBits.Connect,
                            PermissionFlagsBits.ManageChannels,
                            PermissionFlagsBits.MoveMembers
                        ]
                    }
                ],
                reason: `${SERVER_DISPLAY_NAME} temporary voice room`
            });

            await member.voice.setChannel(tempChannel);
        } catch (error) {
            console.error('Temporary Room Error:', error);
        }
    }

    if (
        oldState.channel &&
        oldState.channel.name.startsWith('غرفة-') &&
        oldState.channel.members.size === 0
    ) {
        await oldState.channel.delete().catch(() => {});
    }
});

// ==========================================
// BAN / UNBAN LOGS
// ==========================================

client.on('guildBanAdd', async ban => {
    await sendLog(
        ban.guild,
        'member-ban',
        `تم حظر العضو: ${ban.user.tag}`
    );
});

client.on('guildBanRemove', async ban => {
    await sendLog(
        ban.guild,
        'member-unban',
        `تم فك الحظر عن: ${ban.user.tag}`
    );
});

// ==========================================
// SLASH COMMANDS
// ==========================================

const commands = [
    new SlashCommandBuilder()
        .setName('setup')
        .setDescription(`تجهيز رومات سيرفر ${SERVER_DISPLAY_NAME}`),

    new SlashCommandBuilder()
        .setName('add-channel')
        .setDescription('إضافة روم واحد فقط بدون إعادة تجهيز السيرفر')
        .addStringOption(option =>
            option
                .setName('name')
                .setDescription('اسم الروم الجديد')
                .setRequired(true)
        )
        .addStringOption(option =>
            option
                .setName('type')
                .setDescription('نوع الروم')
                .setRequired(true)
                .addChoices(
                    { name: 'كتابي (Text)', value: 'text' },
                    { name: 'صوتي (Voice)', value: 'voice' }
                )
        )
        .addStringOption(option =>
            option
                .setName('category')
                .setDescription('اسم الكاتيجوري (اختياري)')
                .setRequired(false)
        )
        .addBooleanOption(option =>
            option
                .setName('private')
                .setDescription('هل الروم خاص؟ (اختياري)')
                .setRequired(false)
        ),

    new SlashCommandBuilder()
        .setName('panel')
        .setDescription('إظهار لوحة الأغاني مع الخيارات الثلاثة تحت')
].map(command => command.toJSON());

// ==========================================
// REGISTER COMMANDS
// ==========================================

async function registerCommands() {
    const { TOKEN, CLIENT_ID, GUILD_ID } = process.env;

    if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
        throw new Error('TOKEN or CLIENT_ID or GUILD_ID is missing in .env');
    }

    const rest = new REST({ version: '10' }).setToken(TOKEN);

    await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands }
    );

    console.log('Slash Commands Registered!');
}

// ==========================================
// INTERACTION RESPONSE HELPER
// ==========================================

async function replyPrivate(interaction, content) {
    if (interaction.deferred) {
        return interaction.editReply({ content });
    }

    if (interaction.replied) {
        return interaction.followUp({
            content,
            flags: MessageFlags.Ephemeral
        });
    }

    return interaction.reply({
        content,
        flags: MessageFlags.Ephemeral
    });
}

// ==========================================
// ADD SINGLE CHANNEL HANDLER
// ==========================================

async function handleAddChannel(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return replyPrivate(interaction, 'ليس لديك صلاحية استخدام هذا الأمر.');
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const guild = interaction.guild;
    const rawName = interaction.options.getString('name').trim();
    const type = interaction.options.getString('type');
    const categoryName = interaction.options.getString('category')?.trim();
    const isPrivate = interaction.options.getBoolean('private') || false;

    const channelType = type === 'voice'
        ? ChannelType.GuildVoice
        : ChannelType.GuildText;

    const overwrites = isPrivate ? getPrivateOverwrites(guild) : [];

    let parentId = null;

    if (categoryName) {
        const targetNorm = normalizeChannelName(categoryName);
        let category = guild.channels.cache.find(
            ch =>
                ch.type === ChannelType.GuildCategory &&
                (ch.name === categoryName ||
                    (targetNorm && normalizeChannelName(ch.name) === targetNorm))
        );

        if (!category) {
            category = await getOrCreateCategory(guild, categoryName, overwrites);
        }

        if (category) {
            parentId = category.id;
        }
    }

    const targetChannelNorm = normalizeChannelName(rawName);
    const existing = guild.channels.cache.find(
        item =>
            item.type === channelType &&
            item.parentId === parentId &&
            (item.name === rawName ||
                (targetChannelNorm && normalizeChannelName(item.name) === targetChannelNorm))
    );

    if (existing) {
        return interaction.editReply(`الروم **${existing.name}** موجود مسبقاً.`);
    }

    try {
        const created = await guild.channels.create({
            name: rawName,
            type: channelType,
            parent: parentId,
            permissionOverwrites: overwrites,
            reason: `Added single channel by ${interaction.user.tag}`
        });

        return interaction.editReply(
            `تم إنشاء الروم **${created.name}** بنجاح${categoryName ? ` داخل **${categoryName}**` : ''}.`
        );
    } catch (error) {
        console.error('Add Channel Error:', error);
        return interaction.editReply(`تعذر إنشاء الروم: ${error.message}`);
    }
}

// ==========================================
// INTERACTION HANDLER
// ==========================================

client.on('interactionCreate', async interaction => {
    try {
        if (interaction.isChatInputCommand()) {
            if (interaction.commandName === 'setup') {
                await interaction.deferReply({
                    flags: MessageFlags.Ephemeral
                });

                if (!interaction.memberPermissions?.has(
                    PermissionFlagsBits.Administrator
                )) {
                    return interaction.editReply(
                        'ليس لديك صلاحية استخدام هذا الأمر.'
                    );
                }

                if (setupInProgress.has(interaction.guildId)) {
                    return interaction.editReply(
                        'عملية التجهيز تعمل بالفعل. انتظر حتى تنتهي.'
                    );
                }

                try {
                    await setupServer(interaction.guild);

                    return interaction.editReply(
                        `تم تجهيز رومات ${SERVER_DISPLAY_NAME} بنجاح.`
                    );
                } catch (error) {
                    console.error('Setup Error:', error);

                    return interaction.editReply(
                        `حدث خطأ أثناء التجهيز: ${error.message}`
                    ).catch(() => {});
                }
            }

            if (interaction.commandName === 'add-channel') {
                return handleAddChannel(interaction);
            }

            if (interaction.commandName === 'panel') {
                await createMusicPanel(interaction.channel);
                return replyPrivate(interaction, 'تم إرسال لوحة الأغاني في الروم.');
            }
        }

        if (interaction.isButton()) {
            const queue = distube.getQueue(interaction.guildId);

            if (!queue) {
                return replyPrivate(
                    interaction,
                    'لا توجد أغنية تعمل حالياً.'
                );
            }

            switch (interaction.customId) {
                case 'music_next': {
                    if (!queue.songs || queue.songs.length <= 1) {
                        return replyPrivate(interaction, 'لا توجد أغنية بعدها.');
                    }
                    queue.skip();
                    return replyPrivate(interaction, '➡️ تم الانتقال للي بعدها.');
                }

                case 'music_stop_song': {
                    queue.stop();
                    previousSongsMap.delete(interaction.guildId);
                    return replyPrivate(interaction, '⏹️ تم إيقاف الأغنية.');
                }

                case 'music_prev': {
                    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
                    const res = await playPreviousSong(
                        interaction.guildId,
                        queue,
                        interaction.member,
                        interaction.channel
                    );
                    return interaction.editReply(res.message);
                }
            }
        }
    } catch (error) {
        console.error('Interaction Error:', error);

        if (error.code === 10062 || error.code === 40060) {
            console.error(
                'Interaction expired or was already acknowledged.'
            );
            return;
        }

        if (interaction.isRepliable()) {
            await replyPrivate(
                interaction,
                'حدث خطأ أثناء تنفيذ الأمر.'
            ).catch(() => {});
        }
    }
});

// ==========================================
// READY & STARTUP
// ==========================================

client.once('clientReady', async () => {
    console.log(`Logged in as ${client.user.tag}`);

    try {
        await registerCommands();
    } catch (error) {
        console.error('Register Commands Error:', error);
    }
});

process.on('unhandledRejection', error => {
    console.error('Unhandled Rejection:', error);
});

process.on('uncaughtException', error => {
    console.error('Uncaught Exception:', error);
});

if (!process.env.TOKEN) {
    console.error('TOKEN is missing in .env');
    process.exit(1);
}

client.login(process.env.TOKEN);