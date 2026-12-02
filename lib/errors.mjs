export function premiumMessage(url,locale='en'){
 return /^zh/i.test(locale)?'此技能包需要购买或会员资格：'+url:'This pack needs a purchase or membership: '+url;
}
export function errorData(error){
 return {error:error.message,message:error.humanMessage||error.message,nextTool:error.nextTool,url:error.url,upgradeUrl:error.upgradeUrl};
}
