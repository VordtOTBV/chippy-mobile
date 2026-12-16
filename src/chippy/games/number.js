const { EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } 	= require("discord.js")
const { Random }                                                     	= require('random-js')
const dh 	= require("../handlers/dataHandler.js")
const eh 	= require("../handlers/errorHandler.js")
const ch    = require('../handlers/cardHandler.js')
const xh	= require('../handlers/xpHandler.js')
const dev   = require('../handlers/dev.js')
const ah	= require('../handlers/assetHandler.js')

const colors	= ah.colors()
const random 	= new Random()
const emojis    = ah.dice()

async function main(interaction, bet, userStats, UID, chosen)
{
    const low = new ButtonBuilder()
    .setCustomId("b_low")
    .setLabel("Lower")
    .setStyle(ButtonStyle.Danger)

    const high = new ButtonBuilder()
    .setCustomId("b_high")
    .setLabel("Higher")
    .setStyle(ButtonStyle.Success)

    const row 	= new ActionRowBuilder().addComponents(low, high)
    const embed = new EmbedBuilder()
    .setTitle("Lucky Number")
    .setDescription(`Your number: ${chosen}`)

    let initial = await interaction.editReply({ embeds: [embed], components: [row] })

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

			button.deferUpdate()

            resolve(button)
        })

        collector.on("end", (collected, reason) =>
        {
            if(resolved) return

            resolved = true
            resolve(null)
        })
    })

	high.setDisabled(true)
	lower.setDisabled(true)

	if(!press)
	{
		embed
		.setColor(colors.red)
		.setTitle(`You lost!`)
		.setDescription(`You didn't react in time \n\n-# *You've lost ${bet} Chips*`)
		.setFooter({ text: `The house gives you five seconds` });

		await xh.achievements(userStats, userStats.chips + 50, false, 16, 0)
		return end(userStats, interaction, embed, UID, row)
	}

    let reward      = Number
    let chance      = Number
    let won         = false

    const dealer    = random.integer(1, 99)

    if(dealer > chosen && press.customId === "b_high")      won = true
    else if(dealer < chosen && press.customId === "b_low")  won = true

    if(press.customId === "b_high") chance = (100 - chosen) / 100
    else                            chance = chosen / 100

    reward = bet * (1 / chance)
	reward = Math.floor(reward)

	if(won)
	{
		embed
		.setColor(colors.green)
		.setTitle(`You won!`)
		.setDescription(`Your number: ${chosen} \nDealers number: ${dealer} \n-# Won ${reward} Chips`)
		.setFooter({ text: `My new favorite number!` });

		userStats.chips += reward

		await xh.achievements(userStats, userStats.chips + 50 - reward, true, 16, reward)
		return end(userStats, interaction, embed, UID, row)
	}
	else
	{
		embed
		.setColor(colors.red)
		.setTitle(`You lost!`)
		.setDescription(`Your number: ${chosen} \nDealers number: ${dealer}`)
		.setFooter({ text: `Not such a lucky number now is it` });

		await xh.achievements(userStats, userStats.chips + 50, false, 16, 0)
		return end(userStats, interaction, embed, UID, row)
	}

    end(userStats, interaction, embed, UID, row)
}

async function end(userStats, interaction, embed, UID, row)
{
    userStats.active_game = false;
    dh.userSave(userStats)

    await interaction.editReply({ embeds: [embed], components:[row] })
}

module.exports =
{
    main,
}
