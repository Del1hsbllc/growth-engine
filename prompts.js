// prompts.js
import inquirer from 'inquirer';

export async function askPostGoals() {
  return inquirer.prompt([
    { name: 'followers', message: 'Followers to gain?',   type: 'number' },
    { name: 'likes',     message: 'Likes goal?',         type: 'number' },
    { name: 'comments',  message: 'Comments goal?',      type: 'number' },
    { name: 'saves',     message: 'Saves goal?',         type: 'number' },
    { name: 'shares',    message: 'Shares goal?',        type: 'number' },
  ]);
}

export async function askCreators(allIds) {
  return inquirer.prompt([{
    name: 'chosen',
    message: 'Which creator IDs to include?',
    type: 'checkbox',
    choices: allIds
  }]);
}
