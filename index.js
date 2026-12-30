const TOKEN = process.env.BOT_TOKEN;
const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, getVoiceConnection } = require('@discordjs/voice');
const { spawn } = require('child_process');

const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const VOICE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID;

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
const queue = [];
let player = createAudioPlayer();
let connection = null;

async function getInfo(query) {
  return new Promise((resolve, reject) => {
    const isLink = query.startsWith('http');
    const args = isLink ? ['--no-playlist', '--get-title', '--get-id', query] : ['--no-playlist', '--get-title', '--get-id', `ytsearch1:${query}`];
    const p = spawn('yt-dlp', args);
    let out = '', err = '';
    p.stdout.on('data', d => out += d.toString());
    p.stderr.on('data', d => err += d.toString());
    p.on('close', code => {
      if (code !== 0) return reject(new Error('yt-dlp search fail: ' + err.slice(-300)));
      const lines = out.trim().split('\n');
      resolve({ title: lines[0], url: 'https://www.youtube.com/watch?v=' + lines[1] });
    });
    p.on('error', e => reject(e));
  });
}

async function playNext(interaction) {
  if (queue.length === 0) return;
  const track = queue[0];
  try {
    if (!connection) {
      connection = joinVoiceChannel({ channelId: VOICE_CHANNEL_ID, guildId: GUILD_ID, adapterCreator: interaction.guild.voiceAdapterCreator });
      connection.subscribe(player);
    }
    const ytdlp = spawn('yt-dlp', ['--no-playlist', '-f', 'bestaudio/best', '-o', '-', '--quiet', '--no-warnings', track.url]);
    ytdlp.stderr.on('data', d => console.log('yt-dlp err:', d.toString().slice(0, 500)));
    ytdlp.on('error', e => { throw e; });
    const resource = createAudioResource(ytdlp.stdout, { inlineVolume: true });
    player.play(resource);
    await interaction.followUp(`🎵 Đang phát: **${track.title}**`);
  } catch (e) {
    console.log('Lỗi play thật:', e);
    queue.shift();
    await interaction.followUp(`❌ Lỗi thật: ${e.message}`);
    if (queue.length > 0) playNext(interaction);
  }
}

player.on(AudioPlayerStatus.Idle, () => {
  queue.shift();
  if (queue.length > 0 && global.lastInteraction) playNext(global.lastInteraction);
});
player.on('error', e => console.log('Player error:', e));

client.once('ready', async () => {
  console.log('Bear online:', client.user.tag);
  const cmds = [
    new SlashCommandBuilder().setName('play').setDescription('Phát nhạc').addStringOption(o => o.setName('query').setDescription('Tên bài / link').setRequired(true)),
    new SlashCommandBuilder().setName('skip').setDescription('Skip'),
    new SlashCommandBuilder().setName('stop').setDescription('Dừng'),
    new SlashCommandBuilder().setName('queue').setDescription('Hàng đợi'),
    new SlashCommandBuilder().setName('join').setDescription('Vô voice'),
  ].map(c => c.toJSON());
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: cmds });
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === 'join') {
    connection = joinVoiceChannel({ channelId: VOICE_CHANNEL_ID, guildId: GUILD_ID, adapterCreator: interaction.guild.voiceAdapterCreator });
    connection.subscribe(player);
    return interaction.reply('Bear đã ở đây rồi nè!');
  }
  if (interaction.commandName === 'play') {
    await interaction.deferReply();
    global.lastInteraction = interaction;
    const query = interaction.options.getString('query');
    try {
      const info = await getInfo(query);
      queue.push(info);
      await interaction.followUp(`✅ Đã thêm: **${info.title}**`);
      if (queue.length === 1) playNext(interaction);
    } catch (e) {
      console.log('Lỗi search thật:', e);
      await interaction.followUp(`❌ Lỗi tìm nhạc thật: ${e.message}`);
    }
    return;
  }
  if (interaction.commandName === 'skip') {
    await interaction.deferReply();
    if (queue.length === 0) return interaction.followUp('Không có bài nào để skip!');
    player.stop();
    return interaction.followUp('Đã skip!');
  }
  if (interaction.commandName === 'stop') {
    queue.length = 0; player.stop();
    const conn = getVoiceConnection(GUILD_ID);
    if (conn) conn.destroy(); connection = null;
    return interaction.reply('Bear đã dừng và rời kênh!');
  }
  if (interaction.commandName === 'queue') {
    if (queue.length === 0) return interaction.reply('Hàng đợi trống!');
    return interaction.reply('🎵 Hàng đợi:\n' + queue.map((q, i) => `${i + 1}. ${q.title}`).join('\n'));
  }
});const TOKEN = process.env.BOT_TOKEN;

