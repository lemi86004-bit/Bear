require('dotenv').config();
const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, getVoiceConnection } = require('@discordjs/voice');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const { spawn } = require('child_process');
const { StreamType } = require('@discordjs/voice');
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages]
});

const TOKEN = process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const VOICE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID;

const queue = [];
let player = createAudioPlayer();
let connection = null;

const commands = [
  new SlashCommandBuilder().setName('play').setDescription('Phát nhạc YouTube').addStringOption(o => o.setName('query').setDescription('Tên bài / link YouTube').setRequired(true)),
  new SlashCommandBuilder().setName('skip').setDescription('Bỏ qua bài hiện tại'),
  new SlashCommandBuilder().setName('stop').setDescription('Dừng nhạc và rời kênh'),
  new SlashCommandBuilder().setName('queue').setDescription('Xem hàng đợi'),
  new SlashCommandBuilder().setName('pause').setDescription('Tạm dừng'),
  new SlashCommandBuilder().setName('resume').setDescription('Phát tiếp'),
  new SlashCommandBuilder().setName('join').setDescription('Kêu Bear vô kênh voice'),
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`Bear đã online: ${client.user.tag}`);
  try {
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log('Đã đăng lệnh slash');
  } catch (e) { console.error(e); }
  // Tự động vô kênh voice 24/7
  if (VOICE_CHANNEL_ID) {
    const guild = client.guilds.cache.get(GUILD_ID);
    if (guild) {
      connection = joinVoiceChannel({ channelId: VOICE_CHANNEL_ID, guildId: GUILD_ID, adapterCreator: guild.voiceAdapterCreator, selfDeaf: false });
      connection.subscribe(player);
      console.log('Bear đã vô kênh voice');
    }
  }
});

async function playNext(interaction) {
  if (queue.length === 0) return;
  const track = queue[0];
  try {
  const ytdlp = spawn('yt-dlp', ['--no-playlist', '--no-check-certificate', '--extractor-args', 'youtube:player_client=android', '-f', 'bestaudio[ext=m4a]/bestaudio/best', '-o', '-', track.url]);
ytdlp.stderr.on('data', d => console.log('yt-dlp lỗi:', d.toString()));
const resource = createAudioResource(ytdlp.stdout, { inputType: StreamType.Arbitrary });

   
    player.play(resource);
    player.once(AudioPlayerStatus.Idle, () => {
      queue.shift();
      if (queue.length > 0) playNext(interaction);
    });
    if (interaction) await interaction.followUp(`🎶 Đang phát: **${track.title}**`);
  } catch (e) {
    console.error(e);
    queue.shift();
    if (queue.length > 0) playNext(interaction);
  }
}

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (!connection) {
    const guild = interaction.guild;
    const memberChannel = interaction.member.voice.channel;
    if (!memberChannel) return interaction.reply('Ngài phải vô kênh voice trước đã!');
    connection = joinVoiceChannel({ channelId: memberChannel.id, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator, selfDeaf: false });
    connection.subscribe(player);
  }

  if (interaction.commandName === 'play') {
    await interaction.deferReply();
    const query = interaction.options.getString('query');
    let url = query;
    let title = query;
    try { 
      if (!query.startsWith('http')) {
  const { stdout } = await execAsync(`yt-dlp "ytsearch1:${query}" --get-title --get-url`);
  const lines = stdout.trim().split('\n');
  title = lines[0] || query;
  url = lines[1] || query;
} else {
  const { stdout } = await execAsync(`yt-dlp --get-title "${query}"`);
  title = stdout.trim() || query;
}
      
       
        
        
     
      
      
      
      queue.push({ url, title });
      if (queue.length === 1 && player.state.status !== 'playing') {
        await playNext(interaction);
      } else {
        await interaction.followUp(`➕ Đã thêm vào hàng đợi: **${title}**`);
      }
    } catch (e) {
      console.error(e);
      await interaction.followUp('Lỗi khi phát nhạc, thử link khác đi ngài!');
    }
  }
  if (interaction.commandName === 'skip') {
    await interaction.deferReply();
    if (queue.length === 0) return interaction.followUp('Không có bài nào để skip!');
    queue.shift();
    player.stop();
    if (queue.length > 0) playNext(interaction);
    else await interaction.followUp('Đã skip, hết nhạc rồi!');
  }
  if (interaction.commandName === 'stop') {
    queue.length = 0;
    player.stop();
    const conn = getVoiceConnection(GUILD_ID);
    if (conn) conn.destroy();
    connection = null;
    await interaction.reply('Bear đã dừng và rời kênh!');
  }
  if (interaction.commandName === 'queue') {
    if (queue.length === 0) return interaction.reply('Hàng đợi trống!');
    await interaction.reply('🎵 Hàng đợi:\n' + queue.map((q, i) => `${i + 1}. ${q.title}`).join('\n'));
  }
  if (interaction.commandName === 'pause') { player.pause(); await interaction.reply('Đã tạm dừng!'); }
  if (interaction.commandName === 'resume') { player.unpause(); await interaction.reply('Phát tiếp nè!'); }
  if (interaction.commandName === 'join') {
    await interaction.reply('Bear đã ở đây rồi nè!');
  }
});

client.login(TOKEN);
