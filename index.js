require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Partials,
    ChannelType,
    PermissionFlagsBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    REST,
    Routes,
    SlashCommandBuilder
} = require('discord.js');

const { DisTube } = require('distube');
const { YouTubePlugin } = require('@distube/youtube');

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

const OWNER_ID = '1493231131804303360';

const NAMES = {
    owner: 'A³ | Owner',
    private: '🔒',
    welcome: '✈︎ 𑁔 Welcome',
    songs: '🎵 𑁔 Songs',
    story: 'حط-قصه-واسمعه-',
    prayer: '🕌・مواقيت-الصلاة',
    adhkar: '﴿وَاذْكُر-رَبَّكَ-إِذَا-نَسِيتَ﴾',
    temp: '➕ مؤقّتَ',
    logs: '⇁ 𑁔 Logs'
};

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildModeration
    ],
    partials: [
        Partials.Message,
        Partials.Channel
    ]
});

const distube = new DisTube(client, {
    plugins: [new YouTubePlugin()]
});

const sentPrayer = new Set();
const sentAdhkar = new Set();

function embed(title, description) {
    return new EmbedBuilder()
        .setColor(0x111111)
        .setTitle(title)
        .setDescription(description)
        .setTimestamp();
}

function textChannel(guild, name) {
    return guild.channels.cache.find(
        c => c.type === ChannelType.GuildText && c.name === name
    );
}

function timeRiyadh() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Riyadh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const get = type => parts.find(p => p.type === type).value;

    return {
        date: `${get('year')}-${get('month')}-${get('day')}`,
        time: `${get('hour')}:${get('minute')}`
    };
}

async function log(guild, message) {
    const channel = textChannel(guild, NAMES.logs);
    if (!channel) return;

    await channel.send({
        embeds: [embed('BLACK MAFIA LOGS', message)]
    }).catch(() => {});
}

async function createCategory(guild, name) {
    let category = guild.channels.cache.find(
        c => c.type === ChannelType.GuildCategory && c.name === name
    );

    if (!category) {
        category = await guild.channels.create({
            name,
            type: ChannelType.GuildCategory
        });
    }

    return category;
}

async function createText(guild, name, parent, permissionOverwrites = []) {
    let channel = guild.channels.cache.find(
        c => c.type === ChannelType.GuildText && c.name === name
    );

    if (!channel) {
        channel = await guild.channels.create({
            name,
            type: ChannelType.GuildText,
            parent,
            permissionOverwrites
        });
    }

    return channel;
}

async function createVoice(guild, name, parent) {
    let channel = guild.channels.cache.find(
        c => c.type === ChannelType.GuildVoice && c.name === name
    );

    if (!channel) {
        channel = await guild.channels.create({
            name,
            type: ChannelType.GuildVoice,
            parent
        });
    }

    return channel;
}

async function setupServer(guild) {
    let ownerRole = guild.roles.cache.find(r => r.name === NAMES.owner);

    if (!ownerRole) {
        ownerRole = await guild.roles.create({
            name: NAMES.owner,
            color: 0x111111,
            permissions: [PermissionFlagsBits.Administrator]
        });
    }

    let privateRole = guild.roles.cache.find(r => r.name === NAMES.private);

    if (!privateRole) {
        privateRole = await guild.roles.create({
            name: NAMES.private,
            color: 0x555555
        });
    }

    const owner = await guild.members.fetch(OWNER_ID).catch(() => null);

    if (owner && !owner.roles.cache.has(ownerRole.id)) {
        await owner.roles.add(ownerRole).catch(() => {});
    }

    const info = await createCategory(guild, '⇁ 𑁔 Info');
    const main = await createCategory(guild, '⇁ 𑁔 Main');
    const logs = await createCategory(guild, NAMES.logs);
    const privateCat = await createCategory(guild, '⇁ 𑁔 Privete 🔒');
    const game = await createCategory(guild, '⇁ 𑁔 Game 🍻');
    const temp = await createCategory(guild, 'رومات مؤقّتة');

    const privatePermissions = [
        {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
        },
        {
            id: privateRole.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory
            ]
        },
        {
            id: ownerRole.id,
            allow: [PermissionFlagsBits.ViewChannel]
        },
        {
            id: client.user.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ManageChannels
            ]
        }
    ];

    const logPermissions = [
        {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
        },
        {
            id: ownerRole.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory
            ]
        },
        {
            id: client.user.id,
            allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory
            ]
        }
    ];

    for (const name of [
        NAMES.welcome,
        '📢 𑁔 Announcement',
        '📜 𑁔 Rules',
        '🎉 𑁔 Giveaway',
        '💎 𑁔 Boost',
        '🌐 𑁔 Discord · Link'
    ]) {
        await createText(guild, name, info);
    }

    for (const name of [
        '💬 𑁔 Chat',
        '📱 𑁔 اذكار',
        '😂 𑁔 Memes',
        '💭 𑁔 عبارات',
        'تَكْلِيجات',
        '🔥 𑁔 Streak',
        '☠️ 𑁔 Gang',
        '🎬 𑁔 Clips',
        '📺 𑁔 Streaming',
        NAMES.songs,
        NAMES.story,
        NAMES.prayer,
        NAMES.adhkar,
        'soundcloud',
        'youtube'
    ]) {
        await createText(guild, name, main);
    }

    await createText(guild, '🔒 𑁔 Chat', privateCat, privatePermissions);
    await createText(guild, '🔒 𑁔 Privete Room 2', privateCat, privatePermissions);

    for (const name of [
        'مجلس العووو',
        'عدم الازعاج',
        'مجلس السطلان و العووو',
        'عدم الدخول',
        'Only Cam',
        '💤'
    ]) {
        await createVoice(guild, name, game);
    }

    await createVoice(guild, NAMES.temp, temp);

    for (const name of [
        'member-logs',
        'message-logs',
        'channel-logs',
        'role-logs',
        'voice-logs',
        'moderation-logs',
        'server-logs'
    ]) {
        await createText(guild, name, logs, logPermissions);
    }

    await log(guild, '✅ تم إعداد رومات BLACK MAFIA.');
}

async function sendWelcome(member) {
    const channel = textChannel(member.guild, NAMES.welcome);
    if (!channel) return;

    const welcome = new EmbedBuilder()
        .setColor(0x111111)
        .setTitle('WELCOME TO AL300')
        .setDescription(
            `أهلاً بك ${member}\n\n` +
            `أنت العضو رقم **${member.guild.memberCount}**\n` +
            `صاحب السيرفر: <@${OWNER_ID}>\n` +
            `نتمنى لك وقتاً ممتعاً في BLACK MAFIA.`
        )
        .setThumbnail(member.guild.iconURL({ size: 512 }))
        .setTimestamp();

    await channel.send({ embeds: [welcome] }).catch(() => {});
}

async function playRequest(message, url) {
    const voice = message.member.voice.channel;

    if (!voice) {
        return message.reply('❌ ادخل روم صوتي أولاً.');
    }

    try {
        await distube.play(voice, url, {
            member: message.member,
            textChannel: message.channel
        });
    } catch (error) {
        console.error(error);
        await message.reply('❌ تعذر تشغيل الرابط.');
    }
}

client.once('clientReady', async () => {
    console.log(`BLACK MAFIA ONLINE: ${client.user.tag}`);

    const commands = [
        new SlashCommandBuilder()
            .setName('setup')
            .setDescription('إعداد سيرفر BLACK MAFIA'),

        new SlashCommandBuilder()
            .setName('panel')
            .setDescription('لوحة تحكم الموسيقى')
    ].map(command => command.toJSON());

    if (CLIENT_ID) {
        const rest = new REST({ version: '10' }).setToken(TOKEN);

        await rest.put(
            Routes.applicationCommands(CLIENT_ID),
            { body: commands }
        ).catch(console.error);
    }

    startIslamicReminders();
});

client.on('guildMemberAdd', async member => {
    await sendWelcome(member);
    await log(member.guild, `انضم عضو جديد: ${member.user.tag}`);
});

client.on('guildMemberRemove', async member => {
    await log(member.guild, `غادر عضو: ${member.user.tag}`);
});

client.on('messageCreate', async message => {
    if (!message.guild || message.author.bot) return;

    const content = message.content.trim();

    if (content === '#قفل') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels)) return;

        await message.channel.permissionOverwrites.edit(
            message.guild.roles.everyone,
            { SendMessages: false }
        );

        return message.reply('🔒 تم قفل الروم.');
    }

    if (content === '#فتح') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels)) return;

        await message.channel.permissionOverwrites.edit(
            message.guild.roles.everyone,
            { SendMessages: true }
        );

        return message.reply('🔓 تم فتح الروم.');
    }

    const isMusic = message.channel.name === NAMES.songs;
    const isStory = message.channel.name === NAMES.story;

    const youtube = content.match(
        /https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s]+/i
    );

    if (youtube && (isMusic || isStory)) {
        return playRequest(message, youtube[0]);
    }

    await log(message.guild, `رسالة من ${message.author.tag} في ${message.channel.name}`);
});

client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'setup') {
            if (interaction.user.id !== OWNER_ID) {
                return interaction.reply({
                    content: '❌ هذا الأمر للمالك فقط.',
                    ephemeral: true
                });
            }

            await interaction.deferReply({ ephemeral: true });
            await setupServer(interaction.guild);

            return interaction.editReply('✅ تم إعداد السيرفر.');
        }

        if (interaction.commandName === 'panel') {
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('music_pause')
                    .setLabel('إيقاف مؤقت')
                    .setStyle(ButtonStyle.Secondary),

                new ButtonBuilder()
                    .setCustomId('music_resume')
                    .setLabel('استكمال')
                    .setStyle(ButtonStyle.Success),

                new ButtonBuilder()
                    .setCustomId('music_skip')
                    .setLabel('التالي')
                    .setStyle(ButtonStyle.Primary),

                new ButtonBuilder()
                    .setCustomId('music_stop')
                    .setLabel('إيقاف')
                    .setStyle(ButtonStyle.Danger)
            );

            return interaction.reply({
                content: '🎵 BLACK MAFIA MUSIC PANEL',
                components: [row]
            });
        }
    }

    if (interaction.isButton()) {
        const queue = distube.getQueue(interaction.guildId);

        if (!queue) {
            return interaction.reply({
                content: '❌ لا توجد أغنية تعمل حالياً.',
                ephemeral: true
            });
        }

        try {
            if (interaction.customId === 'music_pause') queue.pause();
            if (interaction.customId === 'music_resume') queue.resume();
            if (interaction.customId === 'music_skip') queue.skip();
            if (interaction.customId === 'music_stop') queue.stop();

            return interaction.reply({
                content: '✅ تم تنفيذ الأمر.',
                ephemeral: true
            });
        } catch {
            return interaction.reply({
                content: '❌ تعذر تنفيذ الأمر.',
                ephemeral: true
            });
        }
    }
});

distube.on('playSong', (queue, song) => {
    queue.textChannel?.send({
        embeds: [
            embed('🎵 BLACK MAFIA MUSIC', `يتم تشغيل: **${song.name}**`)
        ]
    }).catch(() => {});
});

distube.on('addSong', (queue, song) => {
    queue.textChannel?.send(`✅ تمت إضافة **${song.name}** إلى قائمة الانتظار.`).catch(() => {});
});

distube.on('error', (channel, error) => {
    console.error('DisTube Error:', error);
    channel?.send('❌ حدث خطأ أثناء تشغيل الموسيقى.').catch(() => {});
});

client.on('voiceStateUpdate', async (oldState, newState) => {
    const channel = newState.guild.channels.cache.find(
        c => c.name === NAMES.temp && c.type === ChannelType.GuildVoice
    );

    if (newState.channelId === channel?.id) {
        const created = await newState.guild.channels.create({
            name: `غرفة ${newState.member.user.username}`,
            type: ChannelType.GuildVoice,
            parent: channel.parent
        });

        await newState.member.voice.setChannel(created).catch(() => {});
    }

    if (
        oldState.channel &&
        oldState.channel.name.startsWith('غرفة ') &&
        oldState.channel.members.size === 0
    ) {
        await oldState.channel.delete().catch(() => {});
    }
});

async function fetchPrayerTimes() {
    const now = timeRiyadh();
    const date = now.date.split('-').reverse().join('-');

    const url =
        `https://api.aladhan.com/v1/timingsByCity/${date}` +
        '?city=Mecca&country=Saudi%20Arabia&method=4';

    const response = await fetch(url);
    if (!response.ok) throw new Error('Prayer API unavailable');

    const data = await response.json();
    if (data.code !== 200) throw new Error('Prayer API error');

    return data.data.timings;
}

async function startIslamicReminders() {
    async function check() {
        const now = timeRiyadh();

        let timings;

        try {
            timings = await fetchPrayerTimes();
        } catch (error) {
            console.error('Prayer times:', error.message);
            return;
        }

        const prayers = {
            Fajr: 'الفجر',
            Dhuhr: 'الظهر',
            Asr: 'العصر',
            Maghrib: 'المغرب',
            Isha: 'العشاء'
        };

        for (const guild of client.guilds.cache.values()) {
            const prayerChannel = textChannel(guild, NAMES.prayer);
            const adhkarChannel = textChannel(guild, NAMES.adhkar);

            for (const [key, arabic] of Object.entries(prayers)) {
                const prayerTime = timings[key]?.substring(0, 5);
                const stateKey = `${guild.id}-${now.date}-${key}`;

                if (
                    prayerChannel &&
                    prayerTime === now.time &&
                    !sentPrayer.has(stateKey)
                ) {
                    sentPrayer.add(stateKey);

                    await prayerChannel.send({
                        embeds: [
                            embed(
                                '🕌 حان وقت الصلاة',
                                `حان الآن وقت صلاة **${arabic}** في مكة المكرمة.\n\nحيّ على الصلاة، حيّ على الفلاح.`
                            )
                        ]
                    }).catch(() => {});
                }
            }

            const adhkarKey = `${guild.id}-${now.date}`;

            if (
                adhkarChannel &&
                now.time === '09:00' &&
                !sentAdhkar.has(adhkarKey)
            ) {
                sentAdhkar.add(adhkarKey);

                await adhkarChannel.send({
                    embeds: [
                        embed(
                            '🌿 أذكار الصباح',
                            'سبحان الله وبحمده، سبحان الله العظيم.\n\nاللهم اجعل هذا اليوم خيراً وبركة.'
                        )
                    ]
                }).catch(() => {});
            }
        }
    }

    await check();
    setInterval(check, 30000);
}

if (!TOKEN) {
    console.error('❌ TOKEN غير موجود في متغيرات البيئة.');
    process.exit(1);
}

client.login(TOKEN);