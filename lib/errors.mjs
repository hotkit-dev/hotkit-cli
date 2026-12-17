export function premiumMessage(url,locale='en',installing=false){
 if(installing)return /^zh/i.test(locale)?'安装此技能包需要 Pro 会员资格。'+url:'Installing this pack requires a Pro membership. '+url;
 return /^zh/i.test(locale)?'此技能包需要购买或会员资格：'+url:'This pack needs a purchase or membership: '+url;
}
export function errorData(error){
 return {status:error.status,purchase:error.purchase,previewUrl:error.previewUrl,latest:error.latest,problems:error.problems,error:error.message,message:error.humanMessage||error.message,nextTool:error.nextTool,url:error.url,upgradeUrl:error.upgradeUrl};
}
