/* GreatRec: front-end form validation and game-list filtering. */
(function(){
  const forms=document.querySelectorAll('form[data-form]');
  forms.forEach(function(form){
    form.addEventListener('submit',function(event){
      event.preventDefault();
      const target=document.getElementById(form.dataset.feedback);
      if(!target){return;}
      if(!form.reportValidity()){return;}
      if(form.dataset.form==='session'){
        const team1=form.elements.namedItem('team1_id');
        const team2=form.elements.namedItem('team2_id');
        const sport=form.elements.namedItem('sport_id');
        if(team1.value&&team1.value===team2.value){
          target.textContent='Select two different teams. A team cannot play against itself.';
          target.classList.add('shown');return;
        }
        const t1sport=team1.selectedOptions[0].dataset.sport;
        const t2sport=team2.selectedOptions[0].dataset.sport;
        if((team1.value&&t1sport!==sport.value)||(team2.value&&t2sport!==sport.value)){
          target.textContent='Both selected teams must play the chosen sport. Please adjust the team or sport selections.';
          target.classList.add('shown');return;
        }
      }
      if(form.dataset.form==='invite'){
        target.textContent='Demo invitation ready. The player’s status would start as Invited.';
        target.classList.add('shown');
        return;
      }
      if(form.dataset.form==='participation'){
        const nextStatus=form.elements.namedItem('status').value;
        const startingStatus=form.elements.namedItem('current_status');
        startingStatus.value=nextStatus;
        updateParticipationActions(form);
        target.textContent='Demo status: '+startingStatus.selectedOptions[0].textContent+'.';
        target.classList.add('shown');
        return;
      }
      const labels={profile:'User profile',session:'Game session',team:'Team',membership:'Team membership',location:'Location'};
      const what=labels[form.dataset.form]||'Form';
      target.textContent=what+' details validated.';
      target.classList.add('shown');
    });
  });
  const participation=document.querySelector('form[data-form="participation"]');
  const participationActions={
    invited:[['joined','Accept invitation'],['declined','Decline invitation']],
    joined:[['left','Leave game']],
    none:[['joined','Join public game']],
    declined:[['joined','Join public game']],
    left:[['joined','Rejoin public game']]
  };
  function updateParticipationActions(form){
    const status=form.elements.namedItem('current_status').value;
    const actions=participationActions[status].map(([value,label])=>new Option(label,value));
    form.elements.namedItem('status').replaceChildren(new Option('Select action',''),...actions);
  }
  if(participation){
    participation.elements.namedItem('current_status').addEventListener('change',function(){
      updateParticipationActions(participation);
      document.getElementById(participation.dataset.feedback).classList.remove('shown');
    });
    updateParticipationActions(participation);
  }
  const search=document.getElementById('search-form');
  if(search){
    const rows=[...document.querySelectorAll('#search-results tbody tr')];
    const count=document.getElementById('result-count');
    const empty=document.getElementById('search-empty');
    function filter(){
      const sport=search.elements.namedItem('sport_id').value;
      const name=search.elements.namedItem('session_name').value.trim().toLowerCase();
      const location=search.elements.namedItem('location_id').value;
      let visible=0;
      rows.forEach(function(row){
        const matchSport=!sport||row.dataset.sport===sport;
        const matchLocation=!location||row.dataset.location===location;
        const matchName=!name||row.dataset.name.toLowerCase().includes(name);
        const match=matchSport&&matchLocation&&matchName;
        row.hidden=!match;
        if(match)visible++;
      });
      count.textContent=visible+' game'+(visible===1?'':'s')+' found';
      empty.classList.toggle('shown',visible===0);
    }
    search.addEventListener('submit',function(e){e.preventDefault();filter();});
    search.addEventListener('reset',function(){setTimeout(filter,0);});
  }
})();
