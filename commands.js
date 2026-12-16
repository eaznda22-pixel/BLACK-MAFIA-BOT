const {
    SlashCommandBuilder
} = require('discord.js');

const commands = [
    new SlashCommandBuilder()
        .setName('play')
        .setDescription('تشغيل أغنية')
        .addStringOption(option =>
            option.setName('song')
                .setDescription('اسم الأغنية أو رابط YouTube')
                .setRequired(true)
        ),

    new SlashCommandBuilder()
        .setName('skip')
        .setDescription('تخطي الأغنية'),

    new SlashCommandBuilder()
        .setName('stop')
        .setDescription('إيقاف الموسيقى'),

    new SlashCommandBuilder()
        .setName('pause')
        .setDescription('إيقاف مؤقت'),

    new SlashCommandBuilder()
        .setName('resume')
        .setDescription('استكمال الأغنية'),

    new SlashCommandBuilder()
        .setName('queue')
        .setDescription('عرض قائمة الأغاني'),

    new SlashCommandBuilder()
        .setName('panel')
        .setDescription('إظهار لوحة تحكم الموسيقى')
];

module.exports = commands;