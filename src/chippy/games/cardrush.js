const { EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } 	= require("discord.js")
const dh 	= require("../handlers/dataHandler.js")
const eh 	= require("../handlers/errorHandler.js")
const ch    = require('../handlers/cardHandler.js')
const xh	= require('../handlers/xpHandler.js')
const dev   = require('../handlers/dev.js')
const ah	= require('../handlers/assetHandler.js')

const colors = ah.colors()
const values = 
{
	"Ace": 	2,
	"Jack": 10,
	"Queen": 10,
	"King": 10
}

const secretcard	= ah.cards(true)

async function main(interaction, bet, userStats, UID)
{
	const deck 		= await ch.create(UID)
	const xp_rew	= Math.floor(bet / 7)

	let round 		= 1

	if(!deck.success) return eh.error(interaction, deck.reason)

	game(interaction, bet, userStats, UID, round, xp_rew)
}

async function game(interaction, bet, userStats, UID, round, xp_rew)
{
	let chosen 		= 0
	let final 		= 0
	let	drawn 		= await ch.draw(UID)
	let played 		= false
	let force 		= false
	let cashout 	= true
	let reward		= (bet * 2) + (bet * round)
	let remaining	= Number
 		
	const card		= drawn.card
	const emoji     = drawn.emoji
	const points 	= values[card] || card
	remaining 		= drawn.remaining

	const low = new ButtonBuilder()
	.setCustomId("b_low")
	.setLabel("Lower")
	.setStyle(ButtonStyle.Danger)

	const equal = new ButtonBuilder()
	.setCustomId("b_equal")
	.setLabel("Equal")
	.setStyle(ButtonStyle.Secondary)

	const high = new ButtonBuilder()
	.setCustomId("b_high")
	.setLabel("Higher")
	.setStyle(ButtonStyle.Success)

	const row 	= new ActionRowBuilder().addComponents(low, equal, high)
	const embed = new EmbedBuilder()
	.setTitle("High or Low")
	.setDescription(`1. Card: ${emoji} \n2. Card: ${secretcard}`)

	let initial = await interaction.editReply({ embeds: [embed], components:[row] })

	const press = await new Promise(resolve =>
	{
		const collector = initial.createMessageComponentCollector({ time: 5_000 })

		let resolved = false

		collector.on("collect", async button =>
		{
			if(button.user.id !== UID) return button.reply({ content: "This isn't your game!", ephemeral: true })

			if(resolved) return
			resolved = true

			collector.stop("player")

			resolve(button)
		})

		collector.on("end", (collected, reason) =>
		{
			if(resolved) return

			resolved = true
			resolve(null)
		})
	})

	low		.setDisabled(true)
	equal	.setDisabled(true)
	high 	.setDisabled(true)

	if(!press)
	{
		xh.achievements(userStats, userStats.chips, false, 9, 0)

		embed
		.setColor(colors.red)
		.setTitle(`You lost!`)
		.setDescription(`You didn't react in time \n\n-# *You lost ${bet} Chips on Round ${round}*`)
		.setFooter({ text: `The house gives you five seconds` });

		return end(userStats, interaction, embed, bet, UID)
	}

	await press.deferUpdate()

	const dealer_drawn 	= await ch.draw(UID)

	if(!dealer_drawn.success) return eh.error(interaction, dealer_drawn.reason)

	const dealer_card	= dealer_drawn.card
	const dealer_emoji  = dealer_drawn.emoji
	const dealer_points	= values[dealer_card] || dealer_card
	remaining			= dealer_drawn.remaining

	if(press.customId === "b_low")		chosen = 1
	if(press.customId === "b_equal")	chosen = 2
	if(press.customId === "b_high")		chosen = 3
	if(dealer_points < points) 			final = 1
	if(dealer_points === points)		final = 2
	if(dealer_points > points)			final = 3

	if(chosen === 2)	reward = ((bet * 2) + Math.floor(bet / 2)) + (bet * round);

	if(final === chosen) { embed.setColor('#1aa32a').setTitle(`You won!`).setDescription(`You drew a **${emoji}** \nThe dealer drew a **${dealer_emoji}**`) }
	else
	{
		embed
		.setColor(colors.red)
		.setTitle(`You lost!`)
		.setDescription(`1. Card ${emoji} \n2. Card ${dealer_emoji} \n\n-# *You lost ${bet} Chips on Round ${round}*`)
		.setFooter({ text: `The house always wins...` });

		xh.achievements(userStats, userStats.chips, false, 9, 0)

		return end(userStats, interaction, embed, bet, UID)
	}

	round++

	if(round - 1 < 3)
	{
		return game(interaction, bet, userStats, UID, round, xp_rew)
	}
	if(remaining <= 10)
	{
		force = true
	}

	const stop = new ButtonBuilder()
	.setCustomId("b_stop")
	.setEmoji("💳")
	.setLabel("Cash out")
	.setStyle(ButtonStyle.Primary)

	const next = new ButtonBuilder()
	.setCustomId('b_next')
	.setEmoji("⚠️")
	.setLabel("Next round")
	.setStyle(ButtonStyle.Primary)

	const row2 	= new ActionRowBuilder().addComponents(stop, next)

	let prompt = await interaction.editReply({ embeds: [embed], components: [row2] })

	const last = await new Promise(resolve =>
	{
		const collector = prompt.createMessageComponentCollector({ time: 5_000 })

		let resolved = false

		collector.on("collect", async button =>
		{
			if(button.user.id !== UID) return button.reply({ content: "This isn't your game!", ephemeral: true })

			if(resolved) return
			resolved = true

			if(button.customId === "b_stop")	cashout = true
			else								cashout = false

			stop.setDisabled(true)
			next.setDisabled(true)

			collector.stop("player")
			resolve(button)

			resolve(true)
		})

		collector.on("end", (collected, reason) =>
		{
			if(resolved) return

			resolved = true
			resolve(false)
		})
	})

	if(!last) 	cashout = true
	else		last.deferUpdate()

	if(cashout || force)
	{
		if(force)
		{
			reward += bet * 100
			embed.setFooter({ text: `You did it, the stack was done.` })
		}

		embed
		.setColor(colors.green)
		.setTitle(`Game's over`)
		.setDescription(`You cashed out & won ${reward}`)

		userStats.chips += reward

		xh.achievements(userStats, userStats.chips - reward, true, 9, reward)
		xh.leveling(userStats, xp_rew)

		end(userStats, interaction, embed, bet, UID)
	}
	else
	{
		return game(interaction, bet, userStats, UID, round, xp_rew)
	}
}

async function end(userStats, interaction, embed, bet, UID)
{
    userStats.active_game = false;
    dh.userSave(userStats)
    ch.remove(UID)

    initial = await interaction.editReply({ embeds: [embed], components:[] })

/*
    newStats = await dh.userGet(UID)

    const again = new ButtonBuilder()
    .setCustomId('b_again')
    .setEmoji('🔁')
    .setLabel('Play again?')
    .setStyle(ButtonStyle.Primary)

    const row 	= new ActionRowBuilder().addComponents(again)

    initial = await interaction.editReply({ embeds: [embed], components:[row] })

    const press = await new Promise(resolve =>
    {
        const collector = initial.createMessageComponentCollector({ time: 7_000 })

        let resolved = false

        collector.on("collect", async button =>
        {
            if(button.user.id !== UID) 	return button.reply({ content: "This isn't your game!", ephemeral: true })
            if(newStats.chips < bet)	return button.reply({ content: "You can't afford to play again with this bet!", ephemeral: true })
            if(newStats.active_game) 	return button.reply({ content: "You are already playing a game!", ephemeral: true })

            if(resolved) return
            resolved = true

            collector.stop("player")
            resolve(button)

            resolve(true)
        })

        collector.on("end", (collected, reason) =>
        {
            if(resolved) return

            resolved = true
            resolve(null)
        })
    })

    if(!press)
    {
        again.setDisabled(true)
        return interaction.editReply({ components: [row] })
    }
    else
    {
        await press.deferUpdate()

        newStats.chips -= bet
        newStats.active_game = true

        dh.userSave(newStats)

        main(interaction, bet, newStats, UID)
    }
*/
}

module.exports =
{
    main,
}
