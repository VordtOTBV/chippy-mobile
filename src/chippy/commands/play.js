const { SlashCommandBuilder, InteractionContextType, EmbedBuilder, MessageAttachment, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require("discord.js")
const path		= require("path")
const dh 		= require("../handlers/dataHandler.js")
const eh 		= require("../handlers/errorHandler.js")
const dev   	= require('../handlers/dev.js')

var roulette_choices =  
[
    { name: "Red", value: "red"}, 
    { name: "Black", value: "black"},
    { name: "Even", value: "even"},
    { name: "Odd", value: "odd"},
    { name: "1st 12", value: "1st"},
    { name: "2nd 12", value: "2nd"},
    { name: "3rd 12", value: "3rd"},
    { name: "Zero", value: "green"},
]

const horse_choices =
[
	{ name: "⬛ Spades", value: "black"},
    { name: "🟥 Jackie", value: "red"}, 
    { name: "🟨 Giggle", value: "yellow"},
    { name: "🟪 V", value: "purple"},
    { name: "🟧 Juan", value: "orange"},
    { name: "🟩 Hearts", value: "green"},
    { name: "🟫 Dutch", value: "brown"}
]

module.exports = 
{
	data: new SlashCommandBuilder()
	.setName("play")
	.setDescription("Play a game")
	.addSubcommand(subcommand => subcommand 
		.setName("highorlow")
		.setDescription("Which one will it be?")
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("blackjack")
		.setDescription("A casino classic!")
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("baccarat")
		.setDescription("Lucky number, 9?!")
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("roulette")
		.setDescription("Where will the ball land?")
		.addStringOption(option => option
			.setName("fields")
			.setDescription("Which field(s) are you betting on?")
			.setRequired(true)
			.addChoices(...roulette_choices)
		)
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("horse")
		.setDescription("Which horse will win?")
		.addStringOption(option => option
			.setName("horse")
			.setDescription("Which horse are you betting on?")
			.setRequired(true)
			.addChoices(...horse_choices)
		)
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("number")
		.setDescription("99 Numbers but 100 aint one")
		.addIntegerOption(option => option
			.setName("number")
			.setDescription("Your lucky number")
			.setRequired(true)
			.setMaxValue(99)
			.setMinValue(1)
		)
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommandGroup(group => group
		.setName("poker")
		.setDescription("Different kinds of poker")
		.addSubcommand(subcommand => subcommand
			.setName("regular")
			.setDescription("Casino Hold'em")
			.addIntegerOption(option => option
				.setName("bet")
				.setDescription("Your bet")
				.setRequired(false)
				.setMaxValue(1000)
				.setMinValue(1)
			)
		)
		.addSubcommand(subcommand => subcommand
			.setName("royal")
			.setDescription("Your majesty")
			.addIntegerOption(option => option
				.setName("bet")
				.setDescription("Your bet")
				.setRequired(false)
				.setMaxValue(1000)
				.setMinValue(1)
			)
		)
		.addSubcommand(subcommand => subcommand
			.setName("threecard")
			.setDescription("Three cards, one chance")
			.addIntegerOption(option => option
				.setName("bet")
				.setDescription("Your bet")
				.setRequired(false)
				.setMaxValue(1000)
				.setMinValue(1)
			)
		)
		.addSubcommand(subcommand => subcommand
			.setName("pinapple")
			.setDescription("That weird with thing the pinapple")
			.addIntegerOption(option => option
				.setName("bet")
				.setDescription("Your bet")
				.setRequired(false)
				.setMaxValue(1000)
				.setMinValue(1)
			)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("cardrush")
		.setDescription("Can't stop now!")
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("diceroll")
		.setDescription("Even, Odd, Anything?")
		.addIntegerOption(option => option
			.setName("bet")
			.setDescription("Your bet")
			.setRequired(false)
			.setMaxValue(1000)
			.setMinValue(1)
		)
	)
	.addSubcommand(subcommand => subcommand
		.setName("coinflip")
		.setDescription("Easy money, right?")
	)
	.addSubcommand(subcommand => subcommand
		.setName("war")
		.setDescription("Fight the casino!")
	)
	.addSubcommand(subcommand => subcommand
		.setName("slots")
		.setDescription("Pretty lights!")
	)	
	.addSubcommand(subcommand => subcommand
		.setName("luckyseven")
		.setDescription("Spin the lucky wheel!")
	)
	.addSubcommand(subcommand => subcommand
		.setName("crash")
		.setDescription("Samir you are breaking the mult!")
	)
	.addSubcommand(subcommand => subcommand
		.setName("rage")
		.setDescription("Calm down man")
	)
	.addSubcommand(subcommand => subcommand
		.setName("limbo")
		.setDescription("Sir get down")
	)
	.setContexts(
		InteractionContextType.Guild,
		InteractionContextType.BotDM,
		InteractionContextType.PrivateChannel
	),

	async execute(interaction, userStats)
	{
		await interaction.deferReply()

		const bet 			= interaction.options.getInteger('bet') || 50
		const chosen		= interaction.options.getString("fields") || interaction.options.getString("horse") || interaction.options.getInteger('number') || "none"
		const group			= interaction.options.getSubcommandGroup()
		const subcommand 	= interaction.options.getSubcommand();
		const UID			= interaction.user.id

		let game;

		if(group === "poker")	game = require(`../games/poker/${subcommand}.js`)
		else					game = require(`../games/${subcommand}.js`)

		if(!userStats.active_game)
		{			
			if(bet > userStats.chips) 	{ return eh.error(interaction, "You don't have enough chips!") }

			userStats.active_game 	= true
			userStats.chips 		= userStats.chips - bet

			game.main(interaction, bet, userStats, UID, chosen)
        	await dh.userSave(interaction.user.id, userStats)		
        }
		else
		{
			eh.error(interaction, "You are already playing a game!")
		}
	}
}
