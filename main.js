console.log("let welcome")
async function getSongs() {
 let a = await fetch("/songs/")
 let response = await a.text();
 console.log(response)
 let div=document.createElement("div")
 div.innerHTML=response;
 let as=div.getElementsByTagName("a")
let songs=[]
for(let index = 0; index<as.length; index++){
    const element=as[index];
    if(element.href.endsWith(".mp3")){
        songs.push(element.href)
    }
}
return songs
}
const playMusic = (track)=>{
   
  currentSong.src="/songs/"+track
  currentSong.play()
    // audio.play()
}
async function main() {
    // play the song 
    let currentSong;
  let songs= await getSongs()
console.log(songs) 
// show all the song in playlist
let songUL = document.querySelector(".songList").getElementsByTagName("ul")[0]
for (const song of songs){
   let songName = decodeURIComponent(song) 
                    .replace(/\d+\s*-\s*Copy\.mp3$/i, "")
                    .trim()
                    .split(/[/\\]/)          // split by / or \
                    .pop();                  // get filename only

    songUL.innerHTML += 
    `<li><img class="invert" src="music.svg" alt="">
                      <div class="info">
                        <div> ${songName} </div>
                        <div>Swaraj</div>
                      </div>
                      <div class="playNow">
                        <span>Play Now</span>
                        <img  class="invert" src="play.svg" alt="">
                      </div>
                      </li>`;   
} 
 Array.from(document.querySelector(".songList").getElementsByTagName("li")).forEach(e=>{
   e.addEventListener("click",element=>{
   console.log(e.querySelector(".info").firstElementChild.innerHTML)
   playMusic(e.querySelector(".info").firstElementChild.innerHTML.trim())
    })
 })
 
}
main()