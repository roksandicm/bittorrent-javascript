import process, { allowedNodeEnvironmentFlags } from "node:process"
import util from "node:util"
import fs, { chownSync } from "node:fs"
import bencode from "bencode"
import crypto from 'node:crypto'; 
import { arrayBuffer } from "node:stream/consumers";
import net from "node:net"

function encodeBencode(input)
{
  let output = ""
  function encodeInt(element)
  {
    output = output + `i${element}e`
  }

  function encodeString(element)
  {
    output = output + `${element.length}:${element}`
  }

  function encodeList(element)
  {
    output = output + 'l'
    element.forEach(el => {
      if(Number.isInteger(el))
      {
        encodeInt(el)
      }else if(typeof el === 'string')
      {
        encodeString(el)
      }else if(Array.isArray(el))
      {
        encodeList(el)
      }else if(typeof el === 'object' && el !== null && !Array.isArray(el))
      {
        encodeDict(el)
      }
    });
    output = output + 'e'
  }

  function encodeDict(element)
  {
    output = output + 'd'
    for (const [key, value] of Object.entries(element)) 
    {
      encodeString(key)
      if(Number.isInteger(value))
      {
        encodeInt(value)
      }else if(typeof value === 'string')
      {
        encodeString(value)
      }else if(Array.isArray(value))
      {
        encodeList(value)
      }else if(typeof value === 'object' && value !== null && !Array.isArray(value))
      {
        encodeDict(value)
      }
    }
    output = output + 'e'
  }

  if(Number.isInteger(input))
  {
    encodeInt(input)
  }else if(typeof input === 'string')
  {
    encodeString(input)
  }else if(Array.isArray(input))
  {
    encodeList(input)
  }else if(typeof input === 'object' && input !== null && !Array.isArray(input))
  {
    encodeDict(input)
  }

  return output
}

// Examples:
// - decodeBencode("5:hello") -> "hello"
// - decodeBencode("10:hello12345") -> "hello12345"
function decodeBencode(bencodedValue) {

  function decodeInt()
  {
    const krajBroja = bencodedValue.indexOf("e")
    const neparsiraniBroj = bencodedValue.slice(1, krajBroja)
    const broj = parseInt(neparsiraniBroj)
    bencodedValue = bencodedValue.slice(krajBroja + 1)
    return broj
  }

  function decodeString()
  {
    const pocetakStringa = bencodedValue.indexOf(":")
    const duzinaNeparsirana = bencodedValue.slice(0, pocetakStringa)
    const duzinaStringa = parseInt(duzinaNeparsirana)
    const trazeniString = bencodedValue.slice(pocetakStringa+1, pocetakStringa + duzinaStringa + 1)
    bencodedValue = bencodedValue.slice(pocetakStringa + duzinaStringa + 1)
    return trazeniString
  }

  function decodeList()
  {
    const razdvojeniElementi = []
    bencodedValue = bencodedValue.slice(1)
    while (bencodedValue[0] !== "e")
    {
      if(bencodedValue[0] === "i")
      {
        razdvojeniElementi.push(decodeInt())
      }else if(!isNaN(parseInt(bencodedValue[0])))
      {
        razdvojeniElementi.push(decodeString())
      }else if(bencodedValue[0] === "l")
      {
        razdvojeniElementi.push(decodeList())
      }else if(bencodedValue[0] === "d")
      {
        razdvojeniElementi.push(decodeDict())
      }else
      {
        throw new Error("Invalid bencoded value")
      }
    }
    bencodedValue = bencodedValue.slice(1)

    return razdvojeniElementi
  }

  function decodeDict()
  {
    const razdvojeniElementi = {}
    bencodedValue = bencodedValue.slice(1)
    while (bencodedValue[0] !== "e")
    {
      const kljuc = decodeString()

      if(bencodedValue[0] === "i")
      {
        razdvojeniElementi[kljuc] = decodeInt()
      }else if(!isNaN(parseInt(bencodedValue[0])))
      {
        razdvojeniElementi[kljuc] = decodeString()
      }else if(bencodedValue[0] === "l")
      {
        razdvojeniElementi[kljuc] = decodeList()
      }else if(bencodedValue[0] === "d")
      {
        razdvojeniElementi[kljuc] = decodeDict()
      }else
      {
        throw new Error("Invalid bencoded value")
      }
    }
    bencodedValue = bencodedValue.slice(1)

    return razdvojeniElementi
  }

  if (bencodedValue[0] === "i") {
  return decodeInt()
  } else if (bencodedValue[0] === "l") {
    return decodeList()
  } else if (bencodedValue[0] === "d") {
    return decodeDict()
  } else if (!isNaN(parseInt(bencodedValue[0]))) {
    return decodeString()
  } else {
    throw new Error("Invalid bencoded value")
  }
}

function getTorrentInfo(file)
{
  const data = decodeBencode(file)
  const info = data.info
  const bencodedInfo = encodeBencode(info)
  const tmpBuff = Buffer.from(bencodedInfo, "binary");
  const infoHash = crypto.createHash("sha1").update(tmpBuff).digest("hex");
  const infoBuffer = Buffer.from(info.pieces, 'latin1')
  let pieceHashes = []
  for (let i = 0; i < infoBuffer.length; i += 20) 
  {
    const pieceHash = infoBuffer.slice(i, i + 20)
    pieceHashes.push(pieceHash.toString("hex"))
  }
  return {
    trackerURL: data.announce,
    length: info.length,
    infoHash: infoHash,
    pieceLength: info['piece length'],
    pieceHashes: pieceHashes
  }
}

function discoverPeers()
{
  const file = fs.readFileSync(process.argv[3], { encoding: "latin1" })
	const torrentInfo = getTorrentInfo(file)
  let hashZaSlanje = ""
  for(let i = 0; i < torrentInfo.infoHash.length; i += 2)
  {
    const delic = torrentInfo.infoHash.slice(i, i+2)
    hashZaSlanje += `%${delic}`
  }
  const params = new URLSearchParams({
    peer_id: 'StringDuzineDvadeset',
    port: '6881',
    uploaded: '0',
    downloaded: '0',
    left: torrentInfo.length,
    compact: '1'
  })
  const url = torrentInfo.trackerURL + '?' + params.toString() + '&info_hash=' + hashZaSlanje
  return fetch(url)
  .then(res => res.arrayBuffer())
  .then(buffer => {
    const raw = Buffer.from(buffer).toString("latin1")
    const response = decodeBencode(raw)
    const peersBuffer = Buffer.from(response.peers, "latin1")
    let ips = []
    for (let i = 0; i < peersBuffer.length; i += 6) 
    {
      const ip = peersBuffer.slice(i, i + 4)
      const port = peersBuffer.readUInt16BE(i + 4)
      ips.push(`${ip[0]}.${ip[1]}.${ip[2]}.${ip[3]}:${port}`)
    }
    // console.log(ips)
    return ips
  })
  .catch(err => console.log(err))
}


async function peerHandshake()
{
  const buff = Buffer.alloc(68)
  buff.writeUInt8(19, 0)
  buff.write("BitTorrent protocol", 1, 19, 'utf-8')
  const file = fs.readFileSync(process.argv[3], { encoding: "latin1" })
	const torrentInfo = getTorrentInfo(file)
  console.log(torrentInfo)
  buff.write(torrentInfo.infoHash, 28, 'hex')
  buff.write("44016112453175174050", 48, 'utf-8')
  let handshakeDone = false;
  const peerIds = []
  const ips = await discoverPeers()
  let totalLength = torrentInfo.length;
  const pieceLength = torrentInfo.pieceLength;

  //for(let i = 0; i < ips.length; i++)
  //{
    let recBuffer = Buffer.alloc(0)
    let brojac = 0
    const zasebno = ips[0].split(':')
    let payloads = []
    const socket = new net.Socket()
    let odg = Buffer.alloc(0)
    socket.connect(
      {
        host: zasebno[0],
        port: parseInt(zasebno[1])
      }, () =>
      {
        console.log("Connected!")
        socket.write(buff);
      })
    
    socket.on('data', (chunk) => {
      let peerData = chunk
      if(!handshakeDone)
      {
        const remoteInfoHash = chunk.slice(28, 48);
        const remotePeerId = chunk.slice(48, 68);
        peerIds.push(remotePeerId.toString('hex'))
        handshakeDone = true
        peerData = chunk.slice(68)
      }

      if(handshakeDone && peerData.length > 0)
      {
        if(peerData.readUInt8(4) === 5)
        {
          const prefixBuffer = Buffer.alloc(5)
          prefixBuffer.writeUint32BE(1, 0)
          prefixBuffer.writeUint8(2, 4)
          socket.write(prefixBuffer)
        }else if(peerData.readUInt8(4) === 1)
        {
          const reqBuff = Buffer.alloc(17)
          const pieceNumber = Math.ceil(torrentInfo.length / (torrentInfo.pieceLength + .0)) 
          const blocksInPiece = Math.ceil(pieceLength / 16384.0)
          let j = 0
          for(let i = 0; i < pieceNumber; i++)
          {
            j = 0
            while(j < blocksInPiece && ((totalLength - 16384) >= 0))
            {
              reqBuff.writeUint32BE(13, 0)
              reqBuff.writeInt8(6, 4)
              reqBuff.writeUint32BE(i, 5)
              reqBuff.writeUint32BE(j * 16384, 9)
              reqBuff.writeUint32BE(16384, 13)
              socket.write(reqBuff)
              totalLength -= 16384
              j++
              brojac++ 
            } 
            
            if(((totalLength - 16384) < 0) && totalLength > 0)
            {
              reqBuff.writeUint32BE(13, 0)
              reqBuff.writeInt8(6, 4)
              reqBuff.writeUint32BE(i, 5)
              reqBuff.writeUint32BE(j * 16384, 9)
              reqBuff.writeUint32BE(totalLength % 16384, 13)
              socket.write(reqBuff)
              totalLength -= totalLength % 16384
              brojac++ 
            }
          }
        }else
        {
          recBuffer = Buffer.concat([recBuffer, peerData])
          if(recBuffer.length == torrentInfo.length + brojac * 13) // stavljam ovde 13 jer je to overhead za svaku poruku  
          {                                                        // prefix(4byte) + type(1byte) + index(4byte) + begin(4byte)
            socket.end()
            let duzina = 0
            while(recBuffer.length > 0)
            {
              duzina = recBuffer.readInt32BE(0);
              payloads.push(recBuffer.slice(13, duzina+4)) // ovo realno nije potrebno al aj
              odg = Buffer.concat([odg, recBuffer.slice(13, duzina+4)])
              recBuffer = recBuffer.slice(duzina+4)
            }
            console.log(odg.length)
            let pieces = []
            while(odg.length > 0)
            {
              if(odg.length >= pieceLength)
              {
                pieces.push(odg.slice(0, pieceLength))
                odg = odg.slice(pieceLength)
              }else
              {
                const length = odg.length % pieceLength
                pieces.push(odg.slice(0, length))
                odg = odg.slice(length)
              }
            }
            console.log(pieces.length)
            const fd = fs.openSync('output.bin', 'w')
            for(let k = 0; k < pieces.length; k++)
            {
              if(crypto.createHash("sha1").update(pieces[k]).digest("hex") === torrentInfo.pieceHashes[k])
              {
                console.log('podudara se')
              }
              fs.writeSync(fd, pieces[k])
              // console.log(crypto.createHash("sha1").update(pieces[k]).digest("hex"))
            }
            fs.closeSync(fd)
            // payloads.forEach(payloads => {
            //   console.log(payloads.length)
            // });
          }
        }                                                          
      }
    });
  //};
}

// MAGNET 

//"magnet:?xt=urn:btih:ad42ce8109f54c99613ce38f9b4d87e70f24a165&dn=magnet1.gif&tr=http%3A%2F%2Fbittorrent-test-tracker.codecrafters.io%2Fannounce"

function magnet_parse(magnetLink)
{
  let params = magnetLink.slice(8)
  const infoHash = params.slice(12, 52)
  params = params.slice(56)
  const fileName = params.slice(0, params.indexOf('&'))
  const tracker = params.slice(params.indexOf('&')+4)
  let obradjenTracker = ""
  for(let i = 0; i < tracker.length; i++)
  {
    if(tracker[i] !== '%')
    {
      obradjenTracker += tracker[i]
    }else
    {
      let heks = tracker.slice(i+1, i+3)
      obradjenTracker += Buffer.from(heks, 'hex').toString('utf-8')
      i += 2
    }
  }
  // console.log(`Tracker URL: ${obradjenTracker}`)
  // console.log(`Info Hash: ${infoHash}`)
  return {trackerURL: obradjenTracker, infoHash: infoHash}
}

async function find_magnet_peers()
{
  const magnetLink = process.argv[3]
  const url_hash = magnet_parse(magnetLink)

  let hashZaSlanje = ""
  for(let i = 0; i < url_hash.infoHash.length; i += 2)
  {
    const delic = url_hash.infoHash.slice(i, i+2)
    hashZaSlanje += `%${delic}`
  }

  const params = new URLSearchParams({
    peer_id: 'StringDuzineDvadeset',
    port: '6881',
    uploaded: '0',
    downloaded: '0',
    left: 999,
    compact: '1'
  })
  const url = url_hash.trackerURL + '?' + params.toString() + '&info_hash=' + hashZaSlanje

  return fetch(url)
  .then(res => res.arrayBuffer())
  .then(buffer => {
    const raw = Buffer.from(buffer).toString("latin1")
    const response = decodeBencode(raw)
    const peersBuffer = Buffer.from(response.peers, "latin1")
    let ips = []
    for (let i = 0; i < peersBuffer.length; i += 6) 
    {
      const ip = peersBuffer.slice(i, i + 4)
      const port = peersBuffer.readUInt16BE(i + 4)
      ips.push(`${ip[0]}.${ip[1]}.${ip[2]}.${ip[3]}:${port}`)
    }
    return ips
  })
  .catch(err => console.log(err))
}


// node app/main.js magnet_parse "magnet:?xt=urn:btih:ad42ce8109f54c99613ce38f9b4d87e70f24a165&dn=magnet1.gif&tr=http%3A%2F%2Fbittorrent-test-tracker.codecrafters.io%2Fannounce"
async function magnet_handshake() {
  const peers = await find_magnet_peers()
  const buff = Buffer.alloc(68)
  const magnetLink = process.argv[3]
  const parsirani_podaci = magnet_parse(magnetLink)
  buff.writeUInt8(19, 0)
  buff.write("BitTorrent protocol", 1, 19, 'utf-8')
  buff.writeInt8(16, 25)
  buff.write(parsirani_podaci.infoHash, 28, 'hex')
  buff.write("44016112453175174050", 48, 'utf-8')
  const jedanPeer = peers[0].split(':')
  let handshakeDone = false;
  const socket = new net.Socket()
  let peerIds = [] // ovde je niz jer bi inace trebalo biti vise peer-ova, konkretno 3
  let podrzavaEkstenzije = false
  let reqObavljen = false
  let moze_download = false
  let hashPieces = []
  let decodedMetadata
  let dosaoDoKraja = false
  let recBuffer = Buffer.alloc(0)
  let payloads = []
  let odg = Buffer.alloc(0)
  let gotovo_slanje = false
  let brojac = 0

  socket.connect(
    {
      host: jedanPeer[0],
      port: parseInt(jedanPeer[1])
    }, ()=> 
    {
      console.log(`Connected - IP: ${jedanPeer[0]} PORT: ${parseInt(jedanPeer[1])}`)
      socket.write(buff)
    }
  )

  socket.on('data', (chunk) =>
  {
    let peerData = chunk
  
    if(!handshakeDone)
    {
      // console.log(peerData)
      const remoteInfoHash = chunk.slice(28, 48);
      const remotePeerId = chunk.slice(48, 68);
      peerIds.push(remotePeerId.toString('hex'))
      console.log(`Peer ID: ${remotePeerId.toString('hex')}`)
      handshakeDone = true
      if(peerData.readInt8(25) === 16)
      {
        podrzavaEkstenzije = true
      }
      peerData = chunk.slice(68)
    }

    if(handshakeDone && peerData.length > 0)
    {
      if(peerData.readInt8(4) === 5 && !gotovo_slanje)
      {
        if(podrzavaEkstenzije)
        {
          //console.log(peerData)
          const dictZaSlanje = {"m":{"ut_metadata": 16}}
          const msg = encodeBencode(dictZaSlanje)
          let extHandshakeMsg = Buffer.alloc(4 + 1 + 1 + msg.length) //prefix + msg id + extension message id + bencoded dictionary
          extHandshakeMsg.writeUint32BE(2 + msg.length, 0)
          extHandshakeMsg.writeInt8(20, 4)
          extHandshakeMsg.writeInt8(0, 5)
          extHandshakeMsg.write(msg, 6)
          socket.write(extHandshakeMsg)
          peerData = peerData.slice(peerData.readInt32BE(0)+4)
        }
      }
      
      if(peerData.length > 0 && peerData.readInt8(4) === 20 && !reqObavljen && !gotovo_slanje)
      {
        const payload = peerData.slice(6)
        const readable_part = payload.toString().slice(0, payload.length-15)
        const rec_ext_msg = decodeBencode(readable_part+'e')
        console.log(rec_ext_msg)
        console.log(`Peer Metadata Extension ID: ${rec_ext_msg.m.ut_metadata}`)
        //console.log(`${payload[payload.length-2]}.${payload[payload.length-3]}.${payload[payload.length-4]}.${payload[payload.length-5]}`) ovo je your_ip ako zatreba posle
        
        //slanje req msg-a
        const dictZaSlanje = encodeBencode({'msg_type': 0, 'piece': 0})
        const buffZaSlanje = Buffer.alloc(4 + 1 + 1 + dictZaSlanje.length)
        buffZaSlanje.writeInt32BE(2 + dictZaSlanje.length, 0)
        buffZaSlanje.writeInt8(20, 4)
        buffZaSlanje.writeInt8(parseInt(rec_ext_msg.m.ut_metadata), 5)
        buffZaSlanje.write(dictZaSlanje, 6)
        socket.write(buffZaSlanje)
        reqObavljen = true
      }

      if(peerData.length > 0 && peerData.readInt8(4) === 20 && peerData.readInt8(5) === 16 && !gotovo_slanje) //ovde 16 jer sam u extension handshake-u poslao 16 za ut_metadata, da sam poslao npr. 22 proveravao bih 22
      {
        const payload = peerData.slice(6)
        const metadata_piece_legnth = decodeBencode(payload.toString()).total_size
        const metadata = payload.slice(payload.length - metadata_piece_legnth)
        decodedMetadata = decodeBencode(metadata.toString('latin1'))
        const piecesBuffer = Buffer.from(decodedMetadata.pieces, "latin1")

        for (let i = 0; i < piecesBuffer.length; i += 20) 
        {
          const pieceHash = piecesBuffer.slice(i, i + 20)
          hashPieces.push(pieceHash.toString("hex"))
        }

        //slanje interested 
        const buffZaSlanje = Buffer.alloc(5)
        buffZaSlanje.writeInt32BE(1, 0)
        buffZaSlanje.writeInt8(2, 4)
        socket.write(buffZaSlanje)
        //console.log(buffZaSlanje)
      }

      if(peerData.length > 0 && peerData.readInt8(4) === 1 && !gotovo_slanje)
      { 
        console.log(decodedMetadata)
        let totalLength = decodedMetadata.length
        const pieceLength = decodedMetadata['piece length']
        const reqBuff = Buffer.alloc(17)
        const pieceNumber = Math.ceil(totalLength / (pieceLength + .0)) 
        const blocksInPiece = Math.ceil(pieceLength / 16384.0)
        let j = 0
        for(let i = 0; i < pieceNumber; i++)
        {
          j = 0
          while(j < blocksInPiece && ((totalLength - 16384) >= 0))
          {
            reqBuff.writeUint32BE(13, 0)
            reqBuff.writeInt8(6, 4)
            reqBuff.writeUint32BE(i, 5)
            reqBuff.writeUint32BE(j * 16384, 9)
            reqBuff.writeUint32BE(16384, 13)
            socket.write(reqBuff)
            totalLength -= 16384
            j++
            brojac++ 
          } 
          
          if(((totalLength - 16384) < 0) && totalLength > 0)
          {
            reqBuff.writeUint32BE(13, 0)
            reqBuff.writeInt8(6, 4)
            reqBuff.writeUint32BE(i, 5)
            reqBuff.writeUint32BE(j * 16384, 9)
            reqBuff.writeUint32BE(totalLength % 16384, 13)
            socket.write(reqBuff)
            totalLength -= totalLength % 16384
            brojac++ 
          }
        }
        gotovo_slanje = true
        peerData = peerData.slice(peerData.readUInt32BE(0) + 4)
      }

      if(peerData.length > 0 && gotovo_slanje)
      {
        recBuffer = Buffer.concat([recBuffer, peerData])
        console.log(`${recBuffer.length} ${decodedMetadata.length + brojac * 13}`)
        if(recBuffer.length == decodedMetadata.length + brojac * 13) // stavljam ovde 13 jer je to overhead za svaku poruku  
        {                                                        // prefix(4byte) + type(1byte) + index(4byte) + begin(4byte)
          //console.log('usao ovde')
          socket.end()
          let duzina = 0
          while(recBuffer.length > 0)
          {
            duzina = recBuffer.readInt32BE(0);
            payloads.push(recBuffer.slice(13, duzina+4)) // ovo realno nije potrebno al aj
            odg = Buffer.concat([odg, recBuffer.slice(13, duzina+4)])
            recBuffer = recBuffer.slice(duzina+4)
          }
          //console.log(odg.length)
          let pieces = []
          const pieceLength = decodedMetadata['piece length']
          while(odg.length > 0)
          {
            if(odg.length >= pieceLength)
            {
              pieces.push(odg.slice(0, pieceLength))
              odg = odg.slice(pieceLength)
            }else
            {
              const length = odg.length % pieceLength
              pieces.push(odg.slice(0, length))
              odg = odg.slice(length)
            }
          }
          
          const fd = fs.openSync('magnet_output.gif', 'w')
          for(let k = 0; k < pieces.length; k++)
          {
            if(crypto.createHash("sha1").update(pieces[k]).digest("hex") === hashPieces[k])
            {
              console.log('podudara se')
            }else
            {
              console.log(`${crypto.createHash("sha1").update(pieces[k]).digest("hex")}\n${hashPieces[k]}\n\n\n`)
            }
            fs.writeSync(fd, pieces[k])
            // console.log(crypto.createHash("sha1").update(pieces[k]).digest("hex"))
          }
          fs.closeSync(fd)
          payloads.forEach(payloads => {
            console.log(payloads.length)
          });
        }
      }
    }
  })

}

function main() 
{
  const command = process.argv[2];

  if(command === "decode") 
  {
    const bencodedValue = process.argv[3];
    console.log(JSON.stringify(decodeBencode(bencodedValue)));
  }else if (command === "download") 
  {
    peerHandshake()
  }else if(command === "magnet_parse")
  {
    magnet_handshake()
  }else 
  {
    throw new Error(`Unknown command ${command}`);
  }
}

main();
