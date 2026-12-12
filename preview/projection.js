// A shared orthographic projection keeps parallel edges parallel in every preset.
const vertex = `
attribute vec3 position;
attribute vec3 normal;
uniform mat3 basis;
uniform vec4 projection;
varying vec3 direction;
void main() {
  vec3 p = basis * position;
  gl_Position = vec4(p.xy * projection.xy + projection.zw, -p.z*.96, 1.0);
  direction = basis * normal;
}`
const fragment = `
precision mediump float;
uniform vec3 color;
uniform bool stroke;
varying vec3 direction;
void main() {
  if (stroke) { gl_FragColor = vec4(color,1.); return; }
  vec3 n = normalize(direction);
  if (n.z < 0.) n = -n;
  float key = max(0., dot(n,normalize(vec3(-.44,.78,.5))));
  float rim = pow(max(0.,1.-abs(n.z)),3.);
  float spec = pow(max(0.,dot(n,normalize(vec3(-.3,.48,.84)))),28.);
  vec3 light = vec3(.68 + key*.41 + n.y*.09);
  gl_FragColor = vec4(color * light + vec3(.08*rim+.12*spec), 1.);
}`
const edgeInk = [.12,.26,.32], mono = [.43,.73,.76]
function wireIndices(indices) {
  const pairs = new indices.constructor(indices.length*2)
  for (let i=0; i<indices.length; i+=3) {
    const j=i*2
    pairs[j]=pairs[j+5]=indices[i]
    pairs[j+1]=pairs[j+2]=indices[i+1]
    pairs[j+3]=pairs[j+4]=indices[i+2]
  }
  return pairs
}

export function webGL(canvas, scene) {
  const gl = canvas.getContext('webgl', {antialias:true, alpha:true, preserveDrawingBuffer:false})
  if (!gl) return null
  const program = gl.createProgram()
  function shader(kind, code) {
    const id = gl.createShader(kind)
    gl.shaderSource(id,code)
    gl.compileShader(id)
    if (!gl.getShaderParameter(id, gl.COMPILE_STATUS)) throw new Error('graphics')
    gl.attachShader(program,id)
  }
  shader(gl.VERTEX_SHADER,vertex)
  shader(gl.FRAGMENT_SHADER,fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('graphics')
  gl.useProgram(program)
  const pos = gl.getAttribLocation(program,'position'), norm = gl.getAttribLocation(program,'normal')
  const uniform = name => gl.getUniformLocation(program,name)
  const matrix = uniform('basis'), proj = uniform('projection'), rgb = uniform('color'), stroke = uniform('stroke')
  const wide = gl.getExtension('OES_element_index_uint')
  function buffer(values, target=gl.ARRAY_BUFFER) {
    const id = gl.createBuffer()
    gl.bindBuffer(target,id)
    gl.bufferData(target,values,gl.STATIC_DRAW)
    return id
  }
  function attribute(id, attribute) {
    gl.bindBuffer(gl.ARRAY_BUFFER,id)
    gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,0,0)
  }
  const surfaces = scene.buckets.map(b => {
    if (!wide && b.positions.length > 65535*3) throw new Error('graphics')
    const indices = wide ? b.indices : new Uint16Array(b.indices)
    return {group:b.group, color:b.color, pos:buffer(b.positions), normals:buffer(b.normals),
      faces:buffer(indices,gl.ELEMENT_ARRAY_BUFFER), indices}
  })
  const lines = scene.edges.map(e => ({group:e.group,pos:buffer(e.positions),count:e.positions.length/3}))
  const hasSurface = new Set(surfaces.map(b=>b.group))
  gl.enable(gl.DEPTH_TEST)
  gl.enableVertexAttribArray(pos)
  return (m, scale, view, mode) => {
    if (gl.isContextLost()) throw new Error('graphics')
    const wire = mode === 2
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniformMatrix3fv(matrix,false,m)
    gl.uniform4f(proj,2*scale/view.w,2*scale/view.h,2*view.x/view.w,-2*view.y/view.h)
    gl.uniform1i(stroke,wire?1:0)
    gl.enableVertexAttribArray(norm)
    for (const b of surfaces) {
      if (scene.hidden[b.group]) continue
      attribute(b.pos,pos)
      attribute(b.normals,norm)
      gl.uniform3fv(rgb,wire ? edgeInk : mode === 1 ? mono : b.color)
      if (wire && !b.wire) b.wire = buffer(wireIndices(b.indices),gl.ELEMENT_ARRAY_BUFFER)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire?b.wire:b.faces)
      gl.drawElements(wire?gl.LINES:gl.TRIANGLES,b.indices.length*(wire?2:1),wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0)
    }
    gl.disableVertexAttribArray(norm)
    gl.uniform1i(stroke,1)
    gl.uniform3fv(rgb,edgeInk)
    for (const e of lines) {
      if (scene.hidden[e.group] || hasSurface.has(e.group)) continue
      attribute(e.pos,pos)
      gl.drawArrays(gl.LINES,0,e.count)
    }
  }
}

// WebGL can be disabled on low-end phones. Depth-test the same triangles in a bounded pixel buffer.
export function software(canvas, scene) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('graphics')
  const surface = document.createElement('canvas')
  const painter = surface.getContext('2d')
  const depth = new Float32Array(1050000)
  const hasSurface = new Set(scene.buckets.map(b=>b.group))
  return (m, scale, view, mode) => {
    const ratio = Math.min(view.scale, Math.sqrt(1000000/(view.w*view.h)))
    const w = Math.floor(view.w*ratio), h = Math.floor(view.h*ratio)
    if (!w || !h) return
    surface.width = w
    surface.height = h
    const cx = w/2 + view.x*ratio, cy = h/2 + view.y*ratio, s = scale*ratio
    const frame = painter.createImageData(w,h)
    const pixels = frame.data
    depth.fill(-Infinity)
    function vertex(p,i) {
      const x=p[i], y=p[i+1], z=p[i+2]
      return [cx+s*(m[0]*x+m[3]*y+m[6]*z),cy-s*(m[1]*x+m[4]*y+m[7]*z),m[2]*x+m[5]*y+m[8]*z]
    }
    function triangle([x,y,z], [u,v,r], [a,b,c], color) {
      const left=Math.max(0,Math.floor(Math.min(x,u,a))), right=Math.min(w-1,Math.ceil(Math.max(x,u,a)))
      const top=Math.max(0,Math.floor(Math.min(y,v,b))), bottom=Math.min(h-1,Math.ceil(Math.max(y,v,b)))
      const dx=u-x,dy=v-y,ex=a-x,ey=b-y,det=dx*ey-ex*dy
      if (Math.abs(det)<.0001) return
      const nx=s*(dy*(c-z)-ey*(r-z))/det, ny=s*(dx*(c-z)-ex*(r-z))/det
      const light=255*(.66+.45*Math.max(0,-.44*nx+.78*ny+.5)/Math.hypot(nx,ny,1))
      for (let j=top; j<=bottom; j++) {
        for (let i=left; i<=right; i++) {
          const f=((i-x)*ey-(j-y)*ex)/det, g=((j-y)*dx-(i-x)*dy)/det
          if (f<0 || g<0 || f+g>1) continue
          const d=z+(r-z)*f+(c-z)*g, off=j*w+i
          if (d<=depth[off]) continue
          depth[off]=d
          pixels[off*4]=color[0]*light
          pixels[off*4+1]=color[1]*light
          pixels[off*4+2]=color[2]*light
          pixels[off*4+3]=255
        }
      }
    }
    painter.strokeStyle='#1e4251'
    for (const part of scene.buckets) {
      if (scene.hidden[part.group]) continue
      const p=part.positions, idx=part.indices
      painter.beginPath()
      for (let i=0; i<idx.length; i+=3) {
        const a=vertex(p,idx[i]*3), b=vertex(p,idx[i+1]*3), c=vertex(p,idx[i+2]*3)
        if (mode===2) {
          painter.moveTo(a[0],a[1])
          painter.lineTo(b[0],b[1])
          painter.lineTo(c[0],c[1])
          painter.closePath()
        } else triangle(a,b,c,mode===1 ? mono : part.color)
      }
      if (mode===2) painter.stroke()
    }
    if (mode!==2) painter.putImageData(frame,0,0)
    painter.beginPath()
    for (const e of scene.edges) {
      if (scene.hidden[e.group] || hasSurface.has(e.group)) continue
      for (let i=0; i<e.positions.length; i+=6) {
        const a=vertex(e.positions,i), b=vertex(e.positions,i+3)
        painter.moveTo(a[0],a[1])
        painter.lineTo(b[0],b[1])
      }
    }
    painter.stroke()
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(surface,0,0,canvas.width,canvas.height)
  }
}
