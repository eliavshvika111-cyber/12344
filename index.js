const express = require("express");
const app = express();
app.get("/", (req, res) => res.send("Music bot is alive!"));
app.listen(3000);

const { 
    Client, 
    GatewayIntentBits, 
    REST, 
    Routes, 
    SlashCommandBuilder 
} = require("discord.js");

const {
    joinVoiceChannel,
    createAudioPlayer,
    createAudioResource,
    AudioPlayerStatus
} = require("@discordjs/voice");

const ytSearch = require("yt-search");
const play = require("play-dl");

// ENV
const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates
    ]
});

// Music system
let queue = [];
let player = createAudioPlayer();
let connection = null;

// Slash commands
const commands = [
    new SlashCommandBuilder()
        .setName("play")
        .setDescription("נגן שיר")
        .addStringOption(option => 
            option.setName("song").setDescription("שם שיר או לינק").setRequired(true)
        ),

    new SlashCommandBuilder()
        .setName("skip")
        .setDescription("דלג על שיר"),

    new SlashCommandBuilder()
        .setName("stop")
        .setDescription("עצור את המוזיקה"),

    new SlashCommandBuilder()
        .setName("queue")
        .setDescription("הצג תור שירים")
].map(cmd => cmd.toJSON());

// Register commands
const rest = new REST({ version: "10" }).setToken(TOKEN);

rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands })
    .then(() => console.log("Commands registered"))
    .catch(console.error);

// Play next song
async function playNext(interaction = null) {
    if (queue.length === 0) {
        player.stop();
        return;
    }

    const song = queue.shift();
    const stream = await play.stream(song.url);
    const resource = createAudioResource(stream.stream, { inputType: stream.type });

    player.play(resource);
    if (interaction) interaction.followUp(`🎶 מנגן עכשיו: **${song.title}**`);
}

client.on("ready", () => {
    console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const name = interaction.commandName;

    if (name === "play") {
        const songName = interaction.options.getString("song");

        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) return interaction.reply("❌ אתה צריך להיות בחדר קולי.");

        await interaction.deferReply();

        const result = await ytSearch(songName);
        if (!result.videos.length) return interaction.followUp("❌ לא מצאתי שיר.");

        const song = {
            title: result.videos[0].title,
            url: result.videos[0].url
        };

        queue.push(song);

        if (!connection) {
            connection = joinVoiceChannel({
                channelId: voiceChannel.id,
                guildId: interaction.guild.id,
                adapterCreator: interaction.guild.voiceAdapterCreator
            });

            connection.subscribe(player);
        }

        if (player.state.status !== AudioPlayerStatus.Playing) {
            playNext(interaction);
        } else {
            interaction.followUp(`🎵 השיר **${song.title}** נוסף לתור!`);
        }
    }

    if (name === "skip") {
        player.stop();
        interaction.reply("⏭️ מדלג...");
        playNext();
    }

    if (name === "stop") {
        queue = [];
        player.stop();
        interaction.reply("🛑 עצרתי את המוזיקה.");
    }

    if (name === "queue") {
        if (queue.length === 0) return interaction.reply("📭 התור ריק.");

        const list = queue.map((s, i) => `${i + 1}. ${s.title}`).join("\n");
        interaction.reply("🎶 **תור שירים:**\n" + list);
    }
});

client.login(TOKEN);
